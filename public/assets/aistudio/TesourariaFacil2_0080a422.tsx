/**
 * Tesouraria Fácil 2.0 — Painel Operacional e Central de Pendências da Congregação
 * Homologação: HML-C-003
 * Consome exclusivamente a SSOT do databaseService.ts sem duplicar cálculos ou regras financeiras.
 */
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useCompetencia } from '../context/CompetenciaContext';
import { 
  DollarSign, 
  Receipt, 
  Paperclip, 
  AlertCircle, 
  BarChart3, 
  Send, 
  CheckCircle2, 
  Clock, 
  Camera, 
  Upload, 
  ChevronRight, 
  ArrowLeft, 
  ArrowRight,
  Info, 
  Calendar, 
  Building2, 
  UserCheck, 
  Sparkles,
  HelpCircle,
  FileCheck,
  ShieldCheck,
  AlertTriangle,
  RotateCcw,
  Check,
  Lock,
  Plus,
  Package,
  FileText,
  CreditCard,
  Wallet,
  Landmark,
  Coins,
  MessageSquare,
  Search,
  ExternalLink,
  ChevronDown,
  Printer,
  FileSpreadsheet,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowRightLeft,
  Eye,
  QrCode,
  Church,
  History,
  Copy,
  X,
  Loader2,
  RefreshCw,
  ChevronLeft,
  ZoomIn
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Receita, 
  Despesa, 
  ContaPagar, 
  PrestacaoContas, 
  Patrimonio, 
  PatrimonioFoto,
  Filial, 
  User, 
  FormaPagamento,
  MeioFinanceiro,
  ComprovanteTipo, 
  ComprovanteEstado,
  RepasseCalculoResult,
  Dizimista,
  EstadoConservacaoBem,
  AssinaturaDigitalInstitucional,
  DirigenteGovernancaState,
  ReaberturaPrestacaoRequest,
  SolicitacaoRetificacao,
  LancamentoStatusContabil,
  MovimentacaoCustodia,
  TransferenciaEmergencialSede,
  AberturaFinanceiraUnidade,
  SaldoInicialCertificado
} from '../types';
import { databaseService } from '../lib/databaseService';
import { obterFechamentoVigente, obterCustodiaInicialTransportada, getDescricaoStatusGovernancaSede } from '../lib/fechamentoFinanceiroService';
import { calcularRepasseInstitucional, isReceitaElegivelRepasse, isRepasseLiquidado } from '../lib/repasseEngine';
import { 
  calcularBalancoSegregado,
  despesaElegivelParaPosicaoFinanceira,
  despesaElegivelParaExtrato,
  resolverMeioFinanceiroReceita, 
  resolverMeioFinanceiroDespesa,
  sugerirMeioFinanceiro,
  validarCompatibilidadeFinanceira
} from '../utils/financeiroSegregado';
import { obterTotaisCompetenciaExibicao } from '../utils/fechamentoHomologado';
import { reconcileHistoricalScienceFilial10_202609 } from '../lib/reconciliationService';
import { obterDataSugeridaCompetencia, validarDataPertenceCompetencia, obterCompetenciaDespesa } from '../utils/dateUtils';
import { listFiliais } from '../mockData';
import { PrintService } from '../services/PrintService';
import { PrestacaoContasReport } from '../reports/modules/PrestacaoContasReport';
import { SedeFinanceiroReport } from '../reports/modules/SedeFinanceiroReport';
import { PatrimonioReport } from '../reports/modules/PatrimonioReport';
import { ExtratoAnaliticoReport } from '../reports/modules/ExtratoAnaliticoReport';
import { AiPreditivaFacilService } from '../services/aiPreditivaFacilService';
import { ProjecaoFacilResult } from '../types/aiPreditiva';
import { AlertaPreditivoTesoureiro } from './ai/AlertaPreditivoTesoureiro';
import { TendenciasDirigenteCard } from './ai/TendenciasDirigenteCard';
import { ModalTendenciasDirigente } from './ai/ModalTendenciasDirigente';
import { BadgeStatusContabil } from './retificacao/BadgeStatusContabil';
import { ModalSolicitarRetificacao } from './retificacao/ModalSolicitarRetificacao';
import ModalRetificarCustodiaReceita from './retificacao/ModalRetificarCustodiaReceita';
import ModalRetificarCustodiaDespesa from './retificacao/ModalRetificarCustodiaDespesa';
import ModalCorrigirReceitaPix187 from './retificacao/ModalCorrigirReceitaPix187';
import { PainelHomologacaoRetificacoes } from './retificacao/PainelHomologacaoRetificacoes';
import { ModalTransferenciaCustodia } from './ModalTransferenciaCustodia';
import { ModalTransferenciaEmergencial } from './ModalTransferenciaEmergencial';
import { ModalFechamentoCulto } from './ModalFechamentoCulto';
import { ChecklistFechamentoDia } from './ChecklistFechamentoDia';
import { PainelProntidaoPrestacao } from './PainelProntidaoPrestacao';
import { ConsolidacaoRepassesModal } from './ConsolidacaoRepassesModal';
import { obterCongregacoesAtivas } from '../lib/consolidacaoEngine';
import { ModalDetalhesPrestacaoSede } from './ModalDetalhesPrestacaoSede';
import { QRCodeSVG } from 'qrcode.react';

import { FechamentoCulto, RepasseInstitucionalRecebido } from '../types';

export interface TesourariaFacil2Props {
  currentUser: User;
  currentFilial: Filial;
  filiais?: Filial[];
  allPrestacoes?: PrestacaoContas[];
  receitas: Receita[];
  despesas: Despesa[];
  contasPagar: ContaPagar[];
  prestacoes: PrestacaoContas[];
  patrimonios: Patrimonio[];
  dizimistas?: Dizimista[];
  aberturas?: AberturaFinanceiraUnidade[];
  isHydratingAberturas?: boolean;
  initialModal?: ModalType;
  onModalChange?: (modal: ModalType) => void;
  onAddReceita: (rec: Omit<Receita, 'id' | 'criadoEm' | 'criadoPor'>) => Promise<any> | void;
  onAddDespesa: (desp: Omit<Despesa, 'id' | 'criadoEm' | 'criadoPor'>) => Promise<any> | void;
  onAddContaPagar?: (conta: Omit<ContaPagar, 'id' | 'criadoEm'>) => Promise<any> | void;
  onAddDizimista?: (dizimista: Omit<Dizimista, 'id' | 'criadoEm'>) => Promise<any> | void;
  onPayContaPagar?: (id: string, comprovanteUrl?: string, comprovantePath?: string) => Promise<void> | void;
  onAddPrestacao: (prestacao: Omit<PrestacaoContas, 'id' | 'status' | 'situacao' | 'enviadoEm'>) => Promise<void> | void;
  onAddPatrimonio?: (item: Omit<Patrimonio, 'id' | 'criadoEm' | 'codigoPatrimonial'>, fotoFile?: File) => Promise<any> | void;
  onUpdatePatrimonio?: (id: string, updates: Partial<Patrimonio>) => Promise<any> | void;
  onSwitchToErpCompleto?: () => void;
  onNavigateTab?: (tab: string) => void;
}

export type ModalType = 
  | null 
  | 'RECEBER' 
  | 'PAGAR' 
  | 'CONTAS_PAGAR' 
  | 'COMPROVANTES' 
  | 'PRESTACAO' 
  | 'FECHAMENTO_SEDE'
  | 'PATRIMONIO' 
  | 'REPASSE'
  | 'CONSOLIDACAO_REPASSES'
  | 'AJUDA'
  | 'EXTRATO'
  | 'EXTRATO_COMPLETO'
  | 'HOMOLOGACOES_RETIFICACAO'
  | 'TRANSFERENCIA_CUSTODIA'
  | 'TRANSFERENCIA_EMERGENCIAL'
  | 'FECHAMENTO_CULTO';

export default function TesourariaFacil2({
  currentUser,
  currentFilial,
  filiais,
  allPrestacoes,
  receitas,
  despesas,
  contasPagar,
  prestacoes,
  patrimonios,
  dizimistas = [],
  aberturas,
  isHydratingAberturas = false,
  initialModal = null,
  onModalChange,
  onAddReceita,
  onAddDespesa,
  onAddContaPagar,
  onAddDizimista,
  onPayContaPagar,
  onAddPrestacao,
  onAddPatrimonio,
  onUpdatePatrimonio,
  onSwitchToErpCompleto,
  onNavigateTab
}: TesourariaFacil2Props) {
  // Controle de Modal Ativo
  const [activeModal, setActiveModalState] = useState<ModalType>(initialModal);

  const setActiveModal = (modal: ModalType) => {
    setActiveModalState(modal);
    if (onModalChange) {
      onModalChange(modal);
    }
  };

  // Controle de filtro de comprovantes no modal (TODOS, AUSENTES, FISICOS, DIGITAIS)
  const [comprovanteFiltro, setComprovanteFiltro] = useState<'TODOS' | 'AUSENTES' | 'FISICOS' | 'DIGITAIS'>('TODOS');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastType, setToastType] = useState<'success' | 'warning' | 'error'>('success');

  // Identificação do Perfil Operacional vs Governança (HML-C-006)
  const isDirigente = currentUser.role === 'DIRIGENTE_LOCAL';

  // Mês de Referência (YYYY-MM)
  const { competenciaAtiva, setCompetenciaAtiva } = useCompetencia();
  const selectedMonth = competenciaAtiva;
  const setSelectedMonth = setCompetenciaAtiva;

  // Sincronizar quando a unidade ativa (currentFilial) for alterada
  useEffect(() => {
    // Resetar seleções de modal/auditoria específicas da unidade anterior ao alternar congregação
    setSelectedPrestacaoAuditoria(null);
    setSelectedPatrimonioModal(null);
  }, [currentFilial.id]);

  // Sincronizar quando initialModal for alterado externamente (ex: atalhos mobile / sino)
  useEffect(() => {
    if (initialModal !== undefined) {
      setActiveModalState(initialModal);
      if (initialModal === 'COMPROVANTES') {
        setComprovanteFiltro('AUSENTES');
      }
    }
  }, [initialModal]);

  // Projeção Preditiva IA — HML-C-007 (Apoio à Decisão)
  const [projecaoIA, setProjecaoIA] = useState<ProjecaoFacilResult | null>(null);
  const [loadingProjecaoIA, setLoadingProjecaoIA] = useState<boolean>(false);
  const [modalTendenciasOpen, setModalTendenciasOpen] = useState<boolean>(false);

  useEffect(() => {
    let isMounted = true;
    async function carregarProjecao() {
      setLoadingProjecaoIA(true);
      try {
        const res = await AiPreditivaFacilService.obterProjecao(
          currentFilial,
          selectedMonth,
          receitas,
          despesas,
          contasPagar,
          prestacoes
        );
        if (isMounted) {
          setProjecaoIA(res);
        }
      } catch (err) {
        console.warn('[TesourariaFacil2] Falha ao carregar projeção IA:', err);
      } finally {
        if (isMounted) {
          setLoadingProjecaoIA(false);
        }
      }
    }
    carregarProjecao();
    return () => {
      isMounted = false;
    };
  }, [currentFilial.id, selectedMonth, receitas.length, despesas.length, contasPagar.length, prestacoes.length]);

  const showToast = (msg: string, type: 'success' | 'warning' | 'error' = 'success') => {
    setToastMessage(msg);
    setToastType(type);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // ==========================================
  // RETIFICAÇÕES E ESTORNOS (HML-V14-FASE-C)
  // ==========================================
  const [solicitandoRetificacaoItem, setSolicitandoRetificacaoItem] = useState<(Receita | Despesa) | null>(null);
  const [solicitandoRetificacaoTipo, setSolicitandoRetificacaoTipo] = useState<'RECEITA' | 'DESPESA'>('RECEITA');
  const [receitaCustodiaSelecionada, setReceitaCustodiaSelecionada] = useState<Receita | null>(null);
  const [despesaCustodiaSelecionada, setDespesaCustodiaSelecionada] = useState<Despesa | null>(null);
  const [corrigirReceitaPix187Open, setCorrigirReceitaPix187Open] = useState(false);
  const [solicitacoesRetificacao, setSolicitacoesRetificacao] = useState<SolicitacaoRetificacao[]>([]);

  const carregarSolicitacoesRetificacao = useCallback(async () => {
    try {
      const list = await databaseService.getSolicitacoesRetificacao(
        (currentUser.filialId === 'SEDE' || currentUser.role === 'ADMIN' || currentFilial.isSede) ? undefined : currentFilial.id
      );
      setSolicitacoesRetificacao(list);
    } catch (e) {
      console.warn('[TesourariaFacil2] Falha ao carregar solicitações de retificação:', e);
    }
  }, [currentUser.filialId, currentUser.role, currentFilial.id, currentFilial.isSede]);

  useEffect(() => {
    carregarSolicitacoesRetificacao();
  }, [carregarSolicitacoesRetificacao, receitas.length, despesas.length]);

  // Governança Institucional e Fechamento da Sede (HML-SED)
  const [fechamentoUpdateCounter, setFechamentoUpdateCounter] = useState(0);
  const [observacaoConselhoFiscal, setObservacaoConselhoFiscal] = useState('');
  const [loadingFechamentoSede, setLoadingFechamentoSede] = useState(false);
  const [fechamentoSedeErro, setFechamentoSedeErro] = useState<string | null>(null);
  const [fechamentoSedeSucesso, setFechamentoSedeSucesso] = useState<string | null>(null);

  const solicitacoesPendentesIds = useMemo(() => {
    const set = new Set<string>();
    solicitacoesRetificacao.forEach(s => {
      if (s.status === 'PENDENTE') {
        set.add(s.lancamentoOriginalId);
      }
    });
    return set;
  }, [solicitacoesRetificacao]);

  const totalRetificacoesPendentes = useMemo(() => {
    return solicitacoesRetificacao.filter(s => s.status === 'PENDENTE').length;
  }, [solicitacoesRetificacao]);

  // ==========================================
  // TRANSFERÊNCIAS DE CUSTÓDIA (FASE E)
  // ==========================================
  const [movimentacoesCustodia, setMovimentacoesCustodia] = useState<MovimentacaoCustodia[]>([]);

  const carregarMovimentacoesCustodia = useCallback(async () => {
    try {
      const list = await databaseService.getMovimentacoesCustodia(currentFilial.id);
      setMovimentacoesCustodia(list);
    } catch (e) {
      console.warn('[TesourariaFacil2] Falha ao carregar transferências de custódia:', e);
    }
  }, [currentFilial.id]);

  useEffect(() => {
    carregarMovimentacoesCustodia();
  }, [carregarMovimentacoesCustodia]);

  // ==========================================
  // TRANSFERÊNCIAS EMERGENCIAIS PARA A SEDE (HML-V14-EMG)
  // ==========================================
  const [transferenciasEmergenciais, setTransferenciasEmergenciais] = useState<TransferenciaEmergencialSede[]>([]);

  const carregarTransferenciasEmergenciais = useCallback(async () => {
    try {
      const list = await databaseService.getTransferenciasEmergenciais(
        (currentUser.filialId === 'SEDE' || currentUser.role === 'ADMIN' || currentFilial.isSede) ? undefined : currentFilial.id
      );
      setTransferenciasEmergenciais(list);
    } catch (e) {
      console.warn('[TesourariaFacil2] Falha ao carregar transferências emergenciais:', e);
    }
  }, [currentUser.filialId, currentUser.role, currentFilial.id, currentFilial.isSede]);

  useEffect(() => {
    carregarTransferenciasEmergenciais();
    const unsub = databaseService.subscribe(() => {
      carregarTransferenciasEmergenciais();
    });
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'st_transferencias_emergenciais' || !e.key) {
        carregarTransferenciasEmergenciais();
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      unsub();
      window.removeEventListener('storage', handleStorage);
    };
  }, [carregarTransferenciasEmergenciais]);

  const isSedeUser = useMemo(() => {
    return currentUser.role === 'ADMIN' || currentUser.role === 'PASTOR' || currentUser.filialId === 'SEDE' || currentFilial.isSede;
  }, [currentUser.role, currentUser.filialId, currentFilial.isSede]);

  const isSedeFilial = Boolean(currentFilial.isSede || currentFilial.id === 'SEDE');

  const totalEmergenciasPendentes = useMemo(() => {
    if (isSedeUser) {
      return transferenciasEmergenciais.filter(
        t => t.status === 'EXECUTADA_CONGREGACAO' || t.status === 'PENDENTE' || t.status === 'ENVIADA_SEDE'
      ).length;
    }
    return transferenciasEmergenciais.filter(
      t => t.filialId === currentFilial.id && (
        t.status === 'DETERMINADA' || 
        t.status === 'PENDENTE_EXECUCAO' || 
        t.status === 'APROVADA' || 
        t.status === 'PENDENTE'
      )
    ).length;
  }, [transferenciasEmergenciais, isSedeUser, currentFilial.id]);

  const transferenciasEmergenciaisDoMes = useMemo(() => {
    return transferenciasEmergenciais.filter(
      t => t.filialId === currentFilial.id && (
        (t.solicitadoEm || '').startsWith(selectedMonth) ||
        (t.determinadoEm || '').startsWith(selectedMonth) ||
        (t.efetivadoEm || '').startsWith(selectedMonth)
      )
    );
  }, [transferenciasEmergenciais, currentFilial.id, selectedMonth]);

  const transferenciasEmergenciaisEfetivadas = useMemo(() => {
    return transferenciasEmergenciaisDoMes.filter(t => t.status === 'EFETIVADA' || t.status === 'CONCLUIDA' || t.status === 'RECEBIDA_SEDE');
  }, [transferenciasEmergenciaisDoMes]);

  const totalTransferenciasEmergenciaisEfetivadas = useMemo(() => {
    return transferenciasEmergenciaisEfetivadas.reduce((sum, t) => sum + (Number(t.valor) || 0), 0);
  }, [transferenciasEmergenciaisEfetivadas]);

  // ==========================================
  // FECHAMENTO E CONFERÊNCIA DE CULTO (HML-2026-051)
  // ==========================================
  const [fechamentosCulto, setFechamentosCulto] = useState<FechamentoCulto[]>([]);

  const carregarFechamentosCulto = useCallback(async () => {
    try {
      const list = await databaseService.getFechamentosCulto(
        (currentUser.filialId === 'SEDE' || currentUser.role === 'ADMIN' || currentFilial.isSede) ? undefined : currentFilial.id
      );
      setFechamentosCulto(list);
    } catch (e) {
      console.warn('[TesourariaFacil2] Falha ao carregar fechamentos de culto:', e);
    }
  }, [currentUser.filialId, currentUser.role, currentFilial.id, currentFilial.isSede]);

  useEffect(() => {
    carregarFechamentosCulto();
  }, [carregarFechamentosCulto, receitas.length]);

  const totalFechamentosPendentesValidacao = useMemo(() => {
    return fechamentosCulto.filter(f => f.status === 'PENDENTE_VALIDACAO').length;
  }, [fechamentosCulto]);

  // ==========================================
  // CONSOLIDAÇÃO DE REPASSES (SEDE / GERAL) - HML-2026-079
  // ==========================================
  const [repassesRecebidosSede, setRepassesRecebidosSede] = useState<RepasseInstitucionalRecebido[]>([]);
  const [selectedPrestacaoAuditoria, setSelectedPrestacaoAuditoria] = useState<PrestacaoContas | null>(null);

  const carregarRepassesSede = useCallback(async () => {
    try {
      const list = await databaseService.getRepassesInstitucionaisRecebidos();
      setRepassesRecebidosSede(list);
    } catch (e) {
      console.warn('[TesourariaFacil2] Falha ao carregar repasses recebidos na Sede:', e);
    }
  }, []);

  useEffect(() => {
    carregarRepassesSede();
  }, [carregarRepassesSede]);

  const filiaisList = useMemo(() => {
    return (filiais && filiais.length > 0) ? filiais : listFiliais;
  }, [filiais]);

  const filiaisCongregacoes = useMemo(() => {
    return obterCongregacoesAtivas(filiaisList, selectedMonth);
  }, [filiaisList, selectedMonth]);

  const todasPrestacoes = useMemo(() => {
    return (allPrestacoes && allPrestacoes.length > 0) ? allPrestacoes : prestacoes;
  }, [allPrestacoes, prestacoes]);

  // Estatísticas de consolidação de repasses da competência selecionada
  const estatisticasConsolidacaoRepasses = useMemo(() => {
    const repassesConfirmadosMes = repassesRecebidosSede.filter(
      r => r.mesReferencia === selectedMonth
    );
    const totalRecebidoMes = repassesConfirmadosMes.reduce((acc, r) => acc + (Number(r.valor) || 0), 0);
    const totalCongregacoes = filiaisCongregacoes.length;
    const congsConfirmadas = new Set(repassesConfirmadosMes.map(r => r.filialOrigemId)).size;
    const congsPendentes = Math.max(0, totalCongregacoes - congsConfirmadas);

    return {
      totalRecebidoMes,
      totalCongregacoes,
      congsConfirmadas,
      congsPendentes,
      repassesConfirmadosMes
    };
  }, [repassesRecebidosSede, selectedMonth, filiaisCongregacoes]);

  // ==========================================
  // SSOT MATEMÁTICA E CÁLCULOS DO PERÍODO
  // ==========================================
  const filialReceitas = useMemo(() => {
    return receitas.filter(r => {
      if (r.filialId !== currentFilial.id || r.cancelado === true) return false;
      // Match by standard data prefix or by execution date / competency origin for Sede repasses
      const matchesData = (r.data || '').startsWith(selectedMonth);
      const matchesExecucao = currentFilial.isSede && r.dataExecucao && r.dataExecucao.startsWith(selectedMonth);
      const matchesCompetenciaOrigem = currentFilial.isSede && r.competenciaOrigemRepasse && r.competenciaOrigemRepasse === selectedMonth;
      return matchesData || matchesExecucao || matchesCompetenciaOrigem;
    });
  }, [receitas, currentFilial.id, currentFilial.isSede, selectedMonth]);

  const filialDespesas = useMemo(() => {
    return despesas.filter(d =>
      d.filialId === currentFilial.id &&
      (d.data || '').startsWith(selectedMonth) &&
      despesaElegivelParaExtrato(d)
    );
  }, [despesas, currentFilial.id, selectedMonth]);

  // COR-003 / R02-B: Todas as despesas com comprovante ausente na filial (universo global da filial, paridade estrita com o sino do Header)
  const todasDespesasAusentesFilial = useMemo(() => {
    return despesas.filter(d => {
      if (d.cancelado) return false;
      if (d.filialId !== currentFilial.id) return false;
      const isFisico = d.comprovanteEstado === 'FISICO' || d.comprovanteTipo === 'FISICO_ENVELOPE';
      const isValidado = d.comprovanteEstado === 'VALIDADO';
      const isEmConferencia = d.comprovanteEstado === 'EM_CONFERENCIA';
      const hasAttachment = Boolean(d.comprovanteUrl || d.comprovantePath);
      return !isFisico && !isValidado && !isEmConferencia && !hasAttachment;
    });
  }, [despesas, currentFilial.id]);

  const filialCustodiaDoMes = useMemo(() => {
    return movimentacoesCustodia.filter(m => 
      m.filialId === currentFilial.id &&
      m.data.startsWith(selectedMonth) &&
      m.status !== 'CANCELADO'
    );
  }, [movimentacoesCustodia, currentFilial.id, selectedMonth]);

  const filialContasPagar = useMemo(() => {
    return contasPagar.filter(c => c.filialId === currentFilial.id);
  }, [contasPagar, currentFilial.id]);

  // HML-2026-083: Reatividade local imediata para governança / ciência da prestação sem exigir F5
  const [localPrestacoesOverrides, setLocalPrestacoesOverrides] = useState<Record<string, PrestacaoContas>>({});
  const [isReconcilingScience, setIsReconcilingScience] = useState(false);

  const filialPrestacaoDoMes = useMemo(() => {
    const key = `${currentFilial.id}_${selectedMonth}`;
    const pFromProps = prestacoes.find(p => 
      p.filialId === currentFilial.id && 
      p.mesReferencia === selectedMonth
    );
    const pLocal = localPrestacoesOverrides[key];

    if (!pFromProps) return pLocal;
    if (!pLocal) return pFromProps;

    // Preserva os campos canônicos reidratados do Supabase em pFromProps sobre pLocal incompleto
    return {
      ...pLocal,
      ...pFromProps,
      vistoDirigenteLocal: pFromProps.vistoDirigenteLocal ?? pLocal.vistoDirigenteLocal,
      dataVistoDirigente: pFromProps.dataVistoDirigente ?? pLocal.dataVistoDirigente,
      dirigenteNomeVisto: pFromProps.dirigenteNomeVisto ?? pLocal.dirigenteNomeVisto,
      governancaDirigente: pFromProps.governancaDirigente ?? pLocal.governancaDirigente,
      situacao: pFromProps.situacao ?? pLocal.situacao,
      status: pFromProps.status ?? pLocal.status,
      totalReceitas: pFromProps.totalReceitas ?? pLocal.totalReceitas,
      totalDespesas: pFromProps.totalDespesas ?? pLocal.totalDespesas,
      saldo: pFromProps.saldo ?? pLocal.saldo,
    };
  }, [prestacoes, currentFilial.id, selectedMonth, localPrestacoesOverrides]);

  // Governança Canônica SSOT de Fechamento / Retificação Formal
  const fechamentoVigente = useMemo(() => {
    return obterFechamentoVigente(currentFilial.id, selectedMonth);
  }, [currentFilial.id, selectedMonth, localPrestacoesOverrides, fechamentoUpdateCounter]);

  // HML-SED: Segregação SSOT de Atividade Própria vs Interunidades da Sede
  const receitasPropriasSede = useMemo(() => {
    return filialReceitas.filter(r => 
      r.categoria !== 'Entrada Interunidade' && 
      r.subcategoria !== 'Repasse Institucional Regimental (30%)' && 
      r.categoria !== 'Repasses'
    );
  }, [filialReceitas]);

  const totalReceitasPropriasSede = useMemo(() => {
    return receitasPropriasSede.reduce((acc, r) => acc + r.valor, 0);
  }, [receitasPropriasSede]);

  const repassesInterunidadesSede = useMemo(() => {
    return filialReceitas.filter(r => 
      r.categoria === 'Entrada Interunidade' || 
      r.subcategoria === 'Repasse Institucional Regimental (30%)' || 
      r.categoria === 'Repasses'
    );
  }, [filialReceitas]);

  const totalRepassesRecebidosSede = useMemo(() => {
    return repassesInterunidadesSede.reduce((acc, r) => acc + r.valor, 0);
  }, [repassesInterunidadesSede]);

  const totalDespesasPropriasSede = useMemo(() => {
    return filialDespesas
      .filter(despesaElegivelParaPosicaoFinanceira)
      .reduce((acc, d) => acc + d.valor, 0);
  }, [filialDespesas]);

  const resultadoProprioSede = useMemo(() => {
    return totalReceitasPropriasSede - totalDespesasPropriasSede;
  }, [totalReceitasPropriasSede, totalDespesasPropriasSede]);

  const isPeriodoFechado = useMemo(() => {
    const isFechadaSSOT = databaseService.isCompetenciaFechada(currentFilial.id, selectedMonth);
    const isFechamentoFormal = Boolean(fechamentoVigente && fechamentoVigente.statusFechamento === 'FECHADO');
    return isFechadaSSOT || isFechamentoFormal;
  }, [currentFilial.id, selectedMonth, fechamentoVigente]);

  const isHomologadaSede = useMemo(() => {
    const p = filialPrestacaoDoMes;
    if (!p) return false;
    return Boolean(
      (p.homologadoSedeEm && p.homologadoSedePor) ||
      (p.analisadoEm && p.analisadoPor && (p.status === 'Aprovado' || p.situacao === 'Homologada pela Sede'))
    );
  }, [filialPrestacaoDoMes]);

  const versaoVigente = fechamentoVigente?.versao || filialPrestacaoDoMes?.versao || 1;
  const hashFechamentoVigente = fechamentoVigente?.hashFechamento || filialPrestacaoDoMes?.hashSHA256 || 'FECH-133B40B1';

  const solicitacoesRetif = useMemo(() => {
    return filialPrestacaoDoMes?.governancaDirigente?.solicitacoesReabertura || [];
  }, [filialPrestacaoDoMes]);

  const solicitacaoRetifPendente = useMemo(() => {
    return solicitacoesRetif.find(s => s.status === 'Pendente');
  }, [solicitacoesRetif]);

  const [showModalRetificacaoCompetencia, setShowModalRetificacaoCompetencia] = useState(false);
  const [retificacaoCompetenciaForm, setRetificacaoCompetenciaForm] = useState({
    password: '',
    justificativa: '',
    descricaoAlteracao: ''
  });

  // Totais do Período
  const totalReceitas = useMemo(() => {
    return filialReceitas.reduce((sum, r) => sum + r.valor, 0);
  }, [filialReceitas]);

  const totalDespesas = useMemo(() => {
    return filialDespesas
      .filter(despesaElegivelParaPosicaoFinanceira)
      .reduce((sum, d) => sum + d.valor, 0);
  }, [filialDespesas]);

  const quantidadeDespesasEfetivadas = useMemo(() => {
    return filialDespesas.filter(despesaElegivelParaPosicaoFinanceira).length;
  }, [filialDespesas]);

  const quantidadeDespesasNaoEfetivadas = useMemo(() => {
    const statusNaoEfetivados = ['rascunho', 'enviado', 'em_analise', 'em análise', 'pendente', 'aprovado'];
    return filialDespesas.filter(d =>
      !d.cancelado &&
      statusNaoEfetivados.includes(String(d.status || '').trim().toLocaleLowerCase('pt-BR'))
    ).length;
  }, [filialDespesas]);

  const totalDespesasNaoEfetivadas = useMemo(() => {
    // Aprovação é governança, não evidência de desembolso; só EFETIVADO/PAGO compõe saídas.
    const statusNaoEfetivados = ['rascunho', 'enviado', 'em_analise', 'em análise', 'pendente', 'aprovado'];
    return filialDespesas
      .filter(d => !d.cancelado && statusNaoEfetivados.includes(String(d.status || '').trim().toLocaleLowerCase('pt-BR')))
      .reduce((sum, d) => sum + d.valor, 0);
  }, [filialDespesas]);

  const saldoMes = totalReceitas - totalDespesas;

  // Resumo da competência homologada vem do snapshot da prestação, não dos status operacionais atuais.
  const totaisCompetenciaExibicao = useMemo(() => obterTotaisCompetenciaExibicao({
    homologada: isHomologadaSede,
    receitasAtuais: totalReceitas,
    despesasAtuais: totalDespesas,
    prestacao: filialPrestacaoDoMes,
  }), [isHomologadaSede, totalReceitas, totalDespesas, filialPrestacaoDoMes]);


  // SSOT: Posição Financeira Inicial Certificada (public.saldos_iniciais_certificados)
  const [saldosCertificados, setSaldosCertificados] = useState<SaldoInicialCertificado[]>([]);

  useEffect(() => {
    let isMounted = true;
    async function carregarSaldosCertificados() {
      try {
        const res = await databaseService.getSaldosIniciaisCertificados();
        if (isMounted && res && res.length > 0) {
          setSaldosCertificados(res);
        }
      } catch (err) {
        console.warn('⚠️ [TesourariaFacil2] Falha ao carregar saldos certificados:', err);
      }
    }
    carregarSaldosCertificados();
    return () => { isMounted = false; };
  }, [currentFilial.id, selectedMonth]);

  // HML-SED-018-FIX: Saldo Inicial Transportado e Custódia de M-1 (Prioridade SSOT: saldos_iniciais_certificados)
  const custodiaInicialTransportada = useMemo(() => {
    return obterCustodiaInicialTransportada(
      currentFilial.id,
      selectedMonth,
      receitas,
      despesas,
      movimentacoesCustodia,
      currentFilial,
      undefined,
      saldosCertificados
    );
  }, [currentFilial, selectedMonth, receitas, despesas, movimentacoesCustodia, saldosCertificados]);

  const saldoInicialTransportado = custodiaInicialTransportada.saldoInicialOperacional !== undefined
    ? custodiaInicialTransportada.saldoInicialOperacional
    : custodiaInicialTransportada.total;

  // HML-V130-FASE2 & FASE E & HML-SED-018-FIX: Balanço Financeiro Segregado com Custódia Interna
  const balancoSegregado = useMemo(() => {
    return calcularBalancoSegregado(
      currentFilial,
      filialReceitas,
      filialDespesas,
      filialCustodiaDoMes,
      custodiaInicialTransportada
    );
  }, [currentFilial, filialReceitas, filialDespesas, filialCustodiaDoMes, custodiaInicialTransportada]);

  // ==========================================
  // C3.1: CENTRAL DE PENDÊNCIAS (COMPUTADA REATIVA)
  // ==========================================
  const pendencias = useMemo(() => {
    const hojeStr = new Date().toISOString().split('T')[0];

    // 1. Contas a Pagar Vencidas ou a Vencer em 5 dias
    const contasVencendo = filialContasPagar.filter(c => {
      if (c.situacao === 'Pago') return false;
      return c.vencimento <= hojeStr;
    });

    const contasProximas = filialContasPagar.filter(c => {
      if (c.situacao === 'Pago') return false;
      return c.vencimento > hojeStr;
    });

    // 2. Despesas com Comprovante Ausente no Mês
    const despesasAusentes = filialDespesas.filter(d => {
      const isFisico = d.comprovanteEstado === 'FISICO' || d.comprovanteTipo === 'FISICO_ENVELOPE';
      const isValidado = d.comprovanteEstado === 'VALIDADO';
      const isEmConferencia = d.comprovanteEstado === 'EM_CONFERENCIA';
      const hasAttachment = Boolean(d.comprovanteUrl || d.comprovantePath);
      return !isFisico && !isValidado && !isEmConferencia && !hasAttachment;
    });

    // 3. Comprovantes Físicos em Envelope (declarados mas pendentes de entrega)
    const comprovantesFisicos = filialDespesas.filter(d => 
      d.comprovanteEstado === 'FISICO' || d.comprovanteTipo === 'FISICO_ENVELOPE'
    );

    // 4. Comprovantes Devolvidos pela Sede que permanecem com pendência
    const comprovantesDevolvidos = filialDespesas.filter(d => {
      const isFisico = d.comprovanteEstado === 'FISICO' || d.comprovanteTipo === 'FISICO_ENVELOPE';
      const isValidado = d.comprovanteEstado === 'VALIDADO';
      const isEmConferencia = d.comprovanteEstado === 'EM_CONFERENCIA';
      const hasAttachment = Boolean(d.comprovanteUrl || d.comprovantePath);
      const isAusente = !isFisico && !isValidado && !isEmConferencia && !hasAttachment;
      return isAusente && Boolean(d.motivoDevolucao);
    });

    // 5. Situação da Prestação
    const prestacaoPendenteEnvio = !filialPrestacaoDoMes || filialPrestacaoDoMes.situacao === 'Em elaboração';
    const prestacaoProntaParaEnvio = prestacaoPendenteEnvio && despesasAusentes.length === 0 && (totalReceitas > 0 || totalDespesas > 0);

    const totalPendenciasCriticas = contasVencendo.length + despesasAusentes.length + totalEmergenciasPendentes;

    return {
      contasVencendo,
      contasProximas,
      despesasAusentes,
      comprovantesFisicos,
      comprovantesDevolvidos,
      prestacaoPendenteEnvio,
      prestacaoProntaParaEnvio,
      transferenciasPendentes: totalEmergenciasPendentes,
      totalCriticas: totalPendenciasCriticas
    };
  }, [filialContasPagar, filialDespesas, filialPrestacaoDoMes, totalReceitas, totalDespesas, totalEmergenciasPendentes]);

  const [movimentacoesCreditoRepasse, setMovimentacoesCreditoRepasse] = useState<Array<{ tipo: string; competenciaAfetada: string; valor: number }> | null>(null);
  const [erroLedgerCreditoRepasse, setErroLedgerCreditoRepasse] = useState<string | null>(null);
  const ledgerCreditoConfirmado = movimentacoesCreditoRepasse !== null && !erroLedgerCreditoRepasse;

  // ==========================================
  // HML-C-003-R01: MOTOR DE REPASSE INSTITUCIONAL PREVENTIVO
  // ==========================================
  const repasseCalculo = useMemo(() => {
    return calcularRepasseInstitucional({
      filial: currentFilial,
      competencia: selectedMonth,
      receitas,
      despesas,
      contasPagar,
      movimentacoesCredito: movimentacoesCreditoRepasse || [],
      saldoFinanceiroAtual: balancoSegregado.totalSaldo
    });
  }, [currentFilial, selectedMonth, receitas, despesas, contasPagar, movimentacoesCreditoRepasse, balancoSegregado.totalSaldo]);

  // ==========================================
  // DISPONIBILIDADE E POSIÇÃO FINANCEIRA
  // ==========================================
  const totalCompromissosMes = useMemo(() => {
    return pendencias.contasVencendo.reduce((sum, c) => sum + c.valor, 0) +
           pendencias.contasProximas.reduce((sum, c) => sum + c.valor, 0);
  }, [pendencias]);

  // Disponibilidade real computada pelo motor canônico (evita dupla dedução)
  const disponivelAposCompromissos = ledgerCreditoConfirmado ? repasseCalculo.disponivelReal : null;

  // ==========================================
  // ESTADOS DE FORMULÁRIO (UX-001: RESET LIMPO & HML-V130-FASE3 MEIO FINANCEIRO)
  // ==========================================
  // 1. Formulário de Receitas (C02: Dizimistas SSOT & Meio Financeiro)
  const [recDescricao, setRecDescricao] = useState('');
  const [recCategoria, setRecCategoria] = useState('Dízimos');
  const [recSubcategoria, setRecSubcategoria] = useState('Geral');
  const [recValor, setRecValor] = useState('');
  const [recValorDinheiro, setRecValorDinheiro] = useState('');
  const [recValorPix, setRecValorPix] = useState('');
  const [recForma, setRecForma] = useState<FormaPagamento>('Dinheiro');
  const [recMeio, setRecMeio] = useState<MeioFinanceiro>('CAIXA_FISICO');
  const [recData, setRecData] = useState(() => obterDataSugeridaCompetencia(selectedMonth));
  const [recCulto, setRecCulto] = useState('Culto da Família');
  const [recDizimistaId, setRecDizimistaId] = useState<string>('');
  const [recSearchDizimista, setRecSearchDizimista] = useState('');
  const [showNovoDizimistaInline, setShowNovoDizimistaInline] = useState(false);
  const [novoDizimistaNome, setNovoDizimistaNome] = useState('');

  // 2. Formulário de Despesas
  const [despDescricao, setDespDescricao] = useState('');
  const [despFornecedor, setDespFornecedor] = useState('');
  const [despCategoria, setDespCategoria] = useState('Manutenção do Templo');
  const [despValor, setDespValor] = useState('');
  const [despForma, setDespForma] = useState<FormaPagamento | ''>('');
  const [despMeio, setDespMeio] = useState<MeioFinanceiro | ''>('');
  const [despConfirmarDivergencia, setDespConfirmarDivergencia] = useState(false);
  const [despValorDinheiro, setDespValorDinheiro] = useState('');
  const [despValorPix, setDespValorPix] = useState('');
  const [despData, setDespData] = useState(() => obterDataSugeridaCompetencia(selectedMonth));
  const [despCentroCusto, setDespCentroCusto] = useState<'Operacional' | 'Social' | 'Manutenção' | 'Administrativo' | 'Eventos' | 'Construção'>('Operacional');
  const [despComprovanteModo, setDespComprovanteModo] = useState<'DIGITAL' | 'FISICO' | 'AUSENTE'>('DIGITAL');
  const [despSelectedFile, setDespSelectedFile] = useState<File | null>(null);

  // 3. Contas a Pagar (C01: Agendamento e Quitação)
  const [contasPagarTab, setContasPagarTab] = useState<'LISTA' | 'NOVA'>('LISTA');
  const [contaDescricao, setContaDescricao] = useState('');
  const [contaFornecedor, setContaFornecedor] = useState('');
  const [contaCategoria, setContaCategoria] = useState('Contas Fixas (Água/Luz)');
  const [contaValor, setContaValor] = useState('');
  const [contaVencimento, setContaVencimento] = useState(() => obterDataSugeridaCompetencia(selectedMonth));
  const [contaRecorrencia, setContaRecorrencia] = useState<'Nenhuma' | 'Mensal' | 'Semanal' | 'Anual'>('Mensal');
  const [payingConta, setPayingConta] = useState<ContaPagar | null>(null);
  const [payingForma, setPayingForma] = useState<FormaPagamento>('PIX');
  const [payingMeio, setPayingMeio] = useState<MeioFinanceiro>('CONTA_BANCARIA');
  const [payingComprovanteModo, setPayingComprovanteModo] = useState<'DIGITAL' | 'FISICO'>('DIGITAL');
  const [payingFile, setPayingFile] = useState<File | null>(null);
  const [isPayingConta, setIsPayingConta] = useState(false);
  const [isSubmittingConta, setIsSubmittingConta] = useState(false);

  // HML-SED-019: Sincronização automática da data sugerida com a competência operacional selecionada
  useEffect(() => {
    const dataSugerida = obterDataSugeridaCompetencia(selectedMonth);
    setRecData(prev => validarDataPertenceCompetencia(prev, selectedMonth) ? prev : dataSugerida);
    setDespData(prev => validarDataPertenceCompetencia(prev, selectedMonth) ? prev : dataSugerida);
    setContaVencimento(prev => validarDataPertenceCompetencia(prev, selectedMonth) ? prev : dataSugerida);
  }, [selectedMonth]);

  // 4. Regularização de Comprovante Específico
  const [regularizingDespesa, setRegularizingDespesa] = useState<Despesa | null>(null);
  const [regularizingFile, setRegularizingFile] = useState<File | null>(null);

  // 5. Novo Patrimônio Rápido e Consulta (C06 / C06b Evidências)
  const [patrimonioTab, setPatrimonioTab] = useState<'CADASTRO' | 'LISTA'>('CADASTRO');
  const [patrimonioSearch, setPatrimonioSearch] = useState('');
  const [patDescricao, setPatDescricao] = useState('');
  const [patCategoria, setPatCategoria] = useState('Equipamentos de Som');
  const [patValor, setPatValor] = useState('');
  const [patDepartamento, setPatDepartamento] = useState('Templo / Nave');
  const [patEstadoConservacao, setPatEstadoConservacao] = useState<EstadoConservacaoBem>('Não avaliado');
  const [patFile, setPatFile] = useState<File | null>(null);
  const [patFotoPreview, setPatFotoPreview] = useState<string | null>(null);
  const [selectedPatrimonioModal, setSelectedPatrimonioModal] = useState<Patrimonio | null>(null);
  const [isLoadingModalFotos, setIsLoadingModalFotos] = useState(false);
  const [modalFotosError, setModalFotosError] = useState<string | null>(null);
  const [activeFotoIndex, setActiveFotoIndex] = useState(0);
  const [isEnlargedViewerOpen, setIsEnlargedViewerOpen] = useState(false);
  const patFileInputRef = useRef<HTMLInputElement>(null);
  const patCameraInputRef = useRef<HTMLInputElement>(null);
  const appendFotoInputRef = useRef<HTMLInputElement>(null);
  const appendCameraInputRef = useRef<HTMLInputElement>(null);
  const [isUploadingPatrimonioFoto, setIsUploadingPatrimonioFoto] = useState(false);

  // 6. Ajuda / Suporte com a Sede (C07)
  const [ajudaTab, setAjudaTab] = useState<'NOVA' | 'CHAMADOS'>('NOVA');
  const [ajudaAssunto, setAjudaAssunto] = useState('Lançamento ou Despesa');
  const [ajudaMensagem, setAjudaMensagem] = useState('');
  const [chamadosList, setChamadosList] = useState<Array<{ id: string; data: string; assunto: string; mensagem: string; status: 'PENDENTE' | 'RESPONDIDO'; resposta?: string; respondidoEm?: string }>>(() => {
    try {
      const saved = localStorage.getItem(`st_chamados_${currentFilial.id}`);
      return saved ? JSON.parse(saved) : [
        {
          id: 'CHAM-001',
          data: new Date().toISOString().split('T')[0],
          assunto: 'Prestação de Contas Mensal',
          mensagem: 'Gostaria de confirmar se os comprovantes em envelope físico já foram recebidos pela Sede.',
          status: 'RESPONDIDO',
          resposta: 'Sim, o malote foi conferido pela Tesouraria Geral e a prestação está em análise formal.',
          respondidoEm: new Date().toISOString().split('T')[0]
        }
      ];
    } catch {
      return [];
    }
  });

  // 7. Repasse Institucional à Sede (HML-C-003-R01 / HML-2026-CRED-014)
  const [repasseValorInput, setRepasseValorInput] = useState('');
  const [isAdiantamentoRepasse, setIsAdiantamentoRepasse] = useState(false);
  const [repasseForma, setRepasseForma] = useState<'PIX' | 'Transferência Bancária' | 'Depósito Bancário'>('PIX');
  const [repasseFile, setRepasseFile] = useState<File | null>(null);
  const [repasseModo, setRepasseModo] = useState<'DIGITAL' | 'FISICO'>('DIGITAL');
  const [isSubmittingRepasse, setIsSubmittingRepasse] = useState(false);

  // Créditos de Repasse Disponíveis (HML-2026-CRED-049)
  const [creditosRepasseList, setCreditosRepasseList] = useState<any[]>([]);
  const [consumoValorInput, setConsumoValorInput] = useState('');
  const [consumoCompetenciaInput, setConsumoCompetenciaInput] = useState(selectedMonth);
  const [isConsumindoCredito, setIsConsumindoCredito] = useState(false);

  useEffect(() => {
    let ativo = true;
    setMovimentacoesCreditoRepasse(null);
    setErroLedgerCreditoRepasse(null);
    Promise.all([
      databaseService.getCreditosRepasseFilial(currentFilial.id),
      databaseService.getMovimentacoesCreditoRepasseFilial(currentFilial.id)
    ]).then(([creditos, movimentos]) => {
      if (!ativo) return;
      setCreditosRepasseList(creditos.filter(c => Number(c.saldo_disponivel || c.saldoDisponivel || 0) > 0));
      setMovimentacoesCreditoRepasse(movimentos);
    }).catch((err: any) => {
      if (!ativo) return;
      setCreditosRepasseList([]);
      // Null significa ledger não confirmado: nunca converter falha em lista vazia,
      // pois isso faria o motor calcular uma quitação potencialmente incorreta.
      setMovimentacoesCreditoRepasse(null);
      setErroLedgerCreditoRepasse(err?.message || 'Não foi possível confirmar o ledger de créditos.');
    });
    return () => { ativo = false; };
  }, [currentFilial.id]);

  const handleConsumirCredito = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isConsumindoCredito) return;

    const saldoTotal = creditosRepasseList.reduce((acc, c) => acc + Number(c.saldo_disponivel || c.saldoDisponivel || 0), 0);
    const val = Number(consumoValorInput.replace(',', '.'));

    if (isNaN(val) || !isFinite(val) || val <= 0) {
      showToast('Erro: O valor a consumir deve ser estritamente positivo.', 'error');
      return;
    }
    const rounded = Math.round(val * 100) / 100;
    if (Math.abs(val - rounded) > 0.0001) {
      showToast('Erro: O valor informado possui mais de 2 casas decimais.', 'error');
      return;
    }
    if (val > saldoTotal) {
      showToast(`Erro: O valor a consumir (R$ ${val.toFixed(2)}) excede o saldo disponível de crédito (R$ ${saldoTotal.toFixed(2)}).`, 'error');
      return;
    }
    if (!consumoCompetenciaInput || !/^[0-9]{4}-[0-9]{2}$/.test(consumoCompetenciaInput)) {
      showToast('Erro: Competência de consumo inválida. Formato esperado: YYYY-MM.', 'error');
      return;
    }

    try {
      setIsConsumindoCredito(true);
      const idempotencyKey = `idem_consumo_${currentFilial.id}_${consumoCompetenciaInput}_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
      await databaseService.consumirCreditosRepasseFilial({
        igrejaId: currentFilial.id,
        competenciaConsumo: consumoCompetenciaInput,
        valorAConsumir: val,
        saldoDisponivelTotal: saldoTotal,
        idempotencyKey
      });

      showToast(`Consumo de crédito de repasse de R$ ${val.toFixed(2)} realizado com sucesso para a competência ${consumoCompetenciaInput}!`);
      setConsumoValorInput('');
      const updatedList = await databaseService.getCreditosRepasseFilial(currentFilial.id);
      setCreditosRepasseList(updatedList.filter(c => Number(c.saldo_disponivel || c.saldoDisponivel || 0) > 0));
    } catch (err: any) {
      showToast(`Falha no consumo de crédito: ${err.message || 'Erro desconhecido'}`, 'error');
    } finally {
      setIsConsumindoCredito(false);
    }
  };
  const [viewingEtiquetaPatrimonio, setViewingEtiquetaPatrimonio] = useState<Patrimonio | null>(null);
  const repFileInputRef = useRef<HTMLInputElement>(null);
  const repCameraInputRef = useRef<HTMLInputElement>(null);

  // 8. Extrato Financeiro Completo (C03)
  const [extratoTipoFiltro, setExtratoTipoFiltro] = useState<'TODOS' | 'ENTRADA' | 'SAIDA' | 'DIZIMO'>('TODOS');
  const [extratoSearchTerm, setExtratoSearchTerm] = useState('');
  const [extratoPage, setExtratoPage] = useState(1);

  // 9. Governança Pastoral do Dirigente (HML-C-006 / ETAPA 3)
  const [showCienciaConfirmModal, setShowCienciaConfirmModal] = useState(false);
  const [showDevolucaoModal, setShowDevolucaoModal] = useState(false);
  const [cienciaObservacao, setCienciaObservacao] = useState('');
  const [devolucaoMotivo, setDevolucaoMotivo] = useState('');
  const [submittingGovernanca, setSubmittingGovernanca] = useState(false);

  // Dizimistas da filial
  const filialDizimistas = useMemo(() => {
    return dizimistas.filter(d => !d.congregacao || d.congregacao === currentFilial.id || d.congregacao === 'SEDE');
  }, [dizimistas, currentFilial.id]);

  // Patrimônios da filial
  const filialPatrimonios = useMemo(() => {
    return patrimonios.filter(p => p.filialId === currentFilial.id);
  }, [patrimonios, currentFilial.id]);

  // Todas as movimentações para o extrato analítico (C03)
  const todasMovimentacoes = useMemo(() => {
    const list: Array<{
      id: string;
      tipo: 'ENTRADA' | 'SAIDA';
      descricao: string;
      categoria: string;
      valor: number;
      data: string;
      formaPagamento: string;
      dizimistaNome?: string;
      favorecido?: string;
      comprovanteEstado?: string;
      statusContabil?: LancamentoStatusContabil;
      rawItem: Receita | Despesa;
    }> = [];

    filialReceitas.forEach(r => {
      list.push({
        id: r.id,
        tipo: 'ENTRADA',
        descricao: r.descricao,
        categoria: r.categoria,
        valor: r.valor,
        data: r.data,
        formaPagamento: r.formaPagamento,
        dizimistaNome: r.dizimistaNome,
        favorecido: r.dizimistaNome,
        statusContabil: r.statusContabil,
        rawItem: r
      });
    });

    filialDespesas.forEach(d => {
      const isFisico = d.comprovanteEstado === 'FISICO' || d.comprovanteTipo === 'FISICO_ENVELOPE';
      const isValidado = d.comprovanteEstado === 'VALIDADO';
      const hasAttachment = Boolean(d.comprovanteUrl || d.comprovantePath);
      const computedEstado = isValidado ? 'VALIDADO' : isFisico ? 'FISICO' : hasAttachment ? 'DIGITAL' : 'AUSENTE';

      list.push({
        id: d.id,
        tipo: 'SAIDA',
        descricao: d.descricao,
        categoria: d.categoria,
        valor: d.valor,
        data: d.data,
        formaPagamento: d.formaPagamento || 'Caixa',
        favorecido: d.fornecedor,
        comprovanteEstado: computedEstado,
        statusContabil: d.statusContabil,
        rawItem: d
      });
    });

    // A despesa original de uma retificação é retirada dos totais operacionais
    // (status RETIFICADO), mas precisa permanecer no extrato analítico para que
    // L1 + E1 + L2 sejam auditáveis e o total das linhas feche pelo valor líquido.
    const idsJaIncluidos = new Set(list.map(item => item.id));
    despesas
      .filter(d =>
        d.filialId === currentFilial.id &&
        (d.data || '').startsWith(selectedMonth) &&
        d.cancelado !== true &&
        d.statusContabil === 'RETIFICADO' &&
        !idsJaIncluidos.has(d.id)
      )
      .forEach(d => {
        const isFisico = d.comprovanteEstado === 'FISICO' || d.comprovanteTipo === 'FISICO_ENVELOPE';
        const isValidado = d.comprovanteEstado === 'VALIDADO';
        const hasAttachment = Boolean(d.comprovanteUrl || d.comprovantePath);
        const computedEstado = isValidado ? 'VALIDADO' : isFisico ? 'FISICO' : hasAttachment ? 'DIGITAL' : 'AUSENTE';

        list.push({
          id: d.id,
          tipo: 'SAIDA',
          descricao: `${d.descricao} [LANÇAMENTO ORIGINAL RETIFICADO — NÃO ATIVO]`,
          categoria: d.categoria,
          valor: d.valor,
          data: d.data,
          formaPagamento: d.formaPagamento || 'Caixa',
          favorecido: d.fornecedor,
          comprovanteEstado: computedEstado,
          statusContabil: d.statusContabil,
          rawItem: d
        });
      });

    return list.sort((a, b) => b.data.localeCompare(a.data));
  }, [filialReceitas, filialDespesas, despesas, currentFilial.id, selectedMonth]);

  // E-002: Lançamentos / Movimentações de Hoje para confirmação e feedback imediato
  const dataHojeISO = useMemo(() => new Date().toISOString().split('T')[0], []);
  const movimentacoesDeHoje = useMemo(() => {
    return todasMovimentacoes.filter(m => m.data === dataHojeISO);
  }, [todasMovimentacoes, dataHojeISO]);

  // Regra de Competência do Repasse: Verificação de pendências segregadas de meses anteriores
  const pendenciasRepassesAnteriores = useMemo(() => {
    // Fail-closed: sem confirmação do ledger, não calcular nem oferecer quitação histórica.
    if (!ledgerCreditoConfirmado) return [];

    const mesesAnteriores = new Set<string>();
    receitas.filter(r => r.filialId === currentFilial.id).forEach(r => {
      const mes = (r.data || '').substring(0, 7);
      if (mes && mes < selectedMonth) mesesAnteriores.add(mes);
    });
    despesas.filter(d => d.filialId === currentFilial.id).forEach(d => {
      const mes = (d.data || '').substring(0, 7);
      if (mes && mes < selectedMonth) mesesAnteriores.add(mes);
    });

    const pendentes: Array<{ competencia: string; repasseAPagar: number; repasseDevido: number; repasseRealizado: number }> = [];
    Array.from(mesesAnteriores).sort().forEach(comp => {
      const rep = calcularRepasseInstitucional({
        filial: currentFilial,
        competencia: comp,
        receitas,
        despesas,
        contasPagar,
        movimentacoesCredito: movimentacoesCreditoRepasse || []
      });
      if (rep.repasseAPagar > 0.01) {
        pendentes.push({
          competencia: comp,
          repasseAPagar: rep.repasseAPagar,
          repasseDevido: rep.repasseDevidoLiquido,
          repasseRealizado: rep.repasseJaPago
        });
      }
    });
    return pendentes;
  }, [currentFilial, selectedMonth, receitas, despesas, contasPagar, ledgerCreditoConfirmado, movimentacoesCreditoRepasse]);

  // R04-A: Conjunto canônico filtrado para exibição e impressão analítica (sem corte de paginação)
  const extratoFiltradoCompleto = useMemo(() => {
    return todasMovimentacoes.filter(m => {
      // Barreira de segurança: impedir exibição de itens cancelados no Extrato
      if ('cancelado' in m.rawItem && m.rawItem.cancelado === true) {
        return false;
      }

      const matchTipo = 
        extratoTipoFiltro === 'TODOS' ? true :
        extratoTipoFiltro === 'ENTRADA' ? m.tipo === 'ENTRADA' :
        extratoTipoFiltro === 'SAIDA' ? m.tipo === 'SAIDA' :
        m.categoria.toLowerCase().includes('dízimo') || m.categoria.toLowerCase().includes('dizimo');

      const term = extratoSearchTerm.toLowerCase().trim();
      const matchSearch = !term || 
        m.descricao.toLowerCase().includes(term) ||
        m.categoria.toLowerCase().includes(term) ||
        (m.dizimistaNome && m.dizimistaNome.toLowerCase().includes(term)) ||
        (m.favorecido && m.favorecido.toLowerCase().includes(term));

      return matchTipo && matchSearch;
    });
  }, [todasMovimentacoes, extratoTipoFiltro, extratoSearchTerm]);

  // Refs para Câmera e Upload
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const payFileInputRef = useRef<HTMLInputElement>(null);
  const payCameraInputRef = useRef<HTMLInputElement>(null);
  const regFileInputRef = useRef<HTMLInputElement>(null);
  const regCameraInputRef = useRef<HTMLInputElement>(null);

  // Formatador de Moeda
  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);
  };

  // ==========================================
  // HANDLERS DE AÇÃO
  // ==========================================
  const handleSaveReceita = async (e: React.FormEvent) => {
    e.preventDefault();
    const valNum = parseFloat(recValor.replace(',', '.'));
    if (!valNum || valNum <= 0) {
      showToast('Por favor, informe um valor válido para a entrada.', 'warning');
      return;
    }

    // HML-SED-019: Validação da data vs competência selecionada (UX Guard)
    if (!validarDataPertenceCompetencia(recData, selectedMonth)) {
      showToast(`A data da movimentação (${recData}) deve pertencer à competência selecionada (${selectedMonth}).`, 'error');
      return;
    }

    // Validação estrita para Receita Mista (Dinheiro + PIX)
    let composicaoPayload: { valorDinheiro: number; valorPix: number } | undefined = undefined;
    if (recForma === 'PIX + Dinheiro') {
      const vDinheiro = parseFloat(recValorDinheiro.replace(',', '.')) || 0;
      const vPix = parseFloat(recValorPix.replace(',', '.')) || 0;

      if (vDinheiro < 0 || vPix < 0) {
        showToast('As parcelas em Dinheiro e PIX não podem conter valores negativos.', 'error');
        return;
      }

      if (vDinheiro === 0 && vPix === 0) {
        showToast('Informe os valores em Dinheiro e PIX para a receita mista.', 'error');
        return;
      }

      const somaComposicao = Math.round((vDinheiro + vPix) * 100) / 100;
      const totalVal = Math.round(valNum * 100) / 100;
      const diffCentavos = Math.abs(Math.round((somaComposicao - totalVal) * 100));

      if (diffCentavos > 0) {
        showToast(`A soma de Dinheiro (${formatCurrency(vDinheiro)}) + PIX (${formatCurrency(vPix)}) deve ser exatamente igual ao Valor Total (${formatCurrency(valNum)}).`, 'error');
        return;
      }

      composicaoPayload = {
        valorDinheiro: vDinheiro,
        valorPix: vPix
      };
    }

    // SSOT Canônico: Derivar nome do dizimista a partir do ID canônico
    const selectedDizimista = recDizimistaId ? (filialDizimistas.find(d => d.id === recDizimistaId) || dizimistas.find(d => d.id === recDizimistaId)) : null;
    const dizimistaNomeCanonica = selectedDizimista ? selectedDizimista.nomeCompleto : undefined;

    // HML-V130-FASE3: Validação de Compatibilidade Financeira
    const compatibilidade = validarCompatibilidadeFinanceira(recForma, recMeio);
    if (compatibilidade.incoerente && compatibilidade.alerta) {
      showToast(compatibilidade.alerta, 'warning');
    }

    try {
      await onAddReceita({
        descricao: recDescricao.trim() || (selectedDizimista ? `Dízimo de ${selectedDizimista.nomeCompleto}` : `${recCategoria} - ${recCulto}`),
        categoria: recCategoria as any,
        subcategoria: recSubcategoria || undefined,
        valor: valNum,
        data: recData,
        formaPagamento: recForma,
        meioFinanceiro: recMeio,
        composicao: composicaoPayload,
        filialId: currentFilial.id,
        dizimistaId: recDizimistaId || undefined,
        dizimistaNome: dizimistaNomeCanonica,
        observacoes: `Registrado via Tesouraria Fácil (${recCulto}) [${recForma === 'PIX + Dinheiro' ? 'Misto: Dinheiro + PIX' : (recMeio === 'CONTA_BANCARIA' ? 'Bancário' : 'Caixa Físico')}]`
      });

      // Reset UX-001 / HML-SED-019
      setRecDescricao('');
      setRecSubcategoria('Geral');
      setRecValor('');
      setRecValorDinheiro('');
      setRecValorPix('');
      setRecDizimistaId('');
      setRecSearchDizimista('');
      setRecForma('Dinheiro');
      setRecMeio('CAIXA_FISICO');
      setRecData(obterDataSugeridaCompetencia(selectedMonth));
      setActiveModal(null);
      showToast(`Entrada de ${formatCurrency(valNum)} registrada com sucesso!`);
    } catch (err: any) {
      showToast(`Erro ao registrar entrada: ${err.message || err}`, 'error');
    }
  };

  const handleCadastrarNovoDizimistaInline = async () => {
    if (!novoDizimistaNome.trim()) {
      showToast('Informe o nome do membro/dizimista.', 'warning');
      return;
    }

    try {
      let createdId = '';
      if (onAddDizimista) {
        const res = await onAddDizimista({
          nomeCompleto: novoDizimistaNome.trim(),
          congregacao: currentFilial.id
        });
        if (res && res.id) createdId = res.id;
      } else {
        const res = await databaseService.addDizimista({
          nomeCompleto: novoDizimistaNome.trim(),
          congregacao: currentFilial.id,
          criadoEm: new Date().toISOString()
        });
        createdId = res.id;
      }

      if (createdId) {
        setRecDizimistaId(createdId);
      }
      setShowNovoDizimistaInline(false);
      setNovoDizimistaNome('');
      showToast(`Membro "${novoDizimistaNome}" cadastrado e vinculado!`);
    } catch (err: any) {
      showToast(`Erro ao cadastrar membro: ${err.message || err}`, 'error');
    }
  };

  const handleSaveNovaContaPagar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingConta) return;
    const valNum = parseFloat(contaValor.replace(',', '.'));
    if (!valNum || valNum <= 0) {
      showToast('Por favor, informe um valor válido para a conta a pagar.', 'warning');
      return;
    }
    if (!contaDescricao.trim()) {
      showToast('Informe a descrição da conta.', 'warning');
      return;
    }

    setIsSubmittingConta(true);
    try {
      if (onAddContaPagar) {
        await onAddContaPagar({
          descricao: contaDescricao.trim(),
          fornecedor: contaFornecedor.trim() || 'Fornecedor Local',
          categoria: contaCategoria,
          valor: valNum,
          vencimento: contaVencimento,
          recorrencia: contaRecorrencia,
          situacao: 'Pendente',
          filialId: currentFilial.id
        });
      } else {
        await databaseService.addContaPagar({
          descricao: contaDescricao.trim(),
          fornecedor: contaFornecedor.trim() || 'Fornecedor Local',
          categoria: contaCategoria,
          valor: valNum,
          vencimento: contaVencimento,
          recorrencia: contaRecorrencia,
          situacao: 'Pendente',
          filialId: currentFilial.id,
          criadoEm: new Date().toISOString()
        });
      }

      setContaDescricao('');
      setContaFornecedor('');
      setContaValor('');
      setContaVencimento(obterDataSugeridaCompetencia(selectedMonth));
      setContasPagarTab('LISTA');
      setActiveModal(null);
      showToast('Conta a pagar agendada com sucesso!');
    } catch (err: any) {
      showToast(`Erro ao agendar conta: ${err.message || err}`, 'error');
    } finally {
      setIsSubmittingConta(false);
    }
  };

  const handleSaveDespesa = async (e: React.FormEvent) => {
    e.preventDefault();
    const valNum = parseFloat(despValor.replace(',', '.'));
    if (!valNum || valNum <= 0) {
      showToast('Por favor, informe um valor válido para a saída.', 'warning');
      return;
    }

    // HML-SED-019: Validação da data vs competência selecionada (UX Guard)
    if (!validarDataPertenceCompetencia(despData, selectedMonth)) {
      showToast(`A data da movimentação (${despData}) deve pertencer à competência selecionada (${selectedMonth}).`, 'error');
      return;
    }

    // REC-082: a despesa já foi paga fora do ERP; registrar o fato e sinalizar divergência,
    // sem bloquear lançamento retroativo por saldo momentaneamente divergente no sistema.
    let composicaoDespesa: { valorDinheiro: number; valorPix: number; valorOutros: number } | undefined;
    let alertaSaldoCustodia: string | null = null;
    if (despMeio === 'MISTO') {
      const dinheiro = Number(despValorDinheiro.replace(',', '.'));
      const pix = Number(despValorPix.replace(',', '.'));
      if (!Number.isFinite(dinheiro) || !Number.isFinite(pix) || dinheiro < 0 || pix < 0 ||
          Math.round((dinheiro + pix) * 100) !== Math.round(valNum * 100) || dinheiro + pix <= 0) {
        showToast('Informe quanto saiu do cofre e quanto saiu do PIX. A soma deve ser exatamente igual à despesa.', 'error');
        return;
      }
      if (dinheiro > balancoSegregado.caixaSaldo + 0.001 || pix > balancoSegregado.bancoSaldo + 0.001) {
        alertaSaldoCustodia = `Lançamento registrado, mas a custódia ficará divergente: cofre antes do registro ${formatCurrency(balancoSegregado.caixaSaldo)}; PIX ${formatCurrency(balancoSegregado.bancoSaldo)}. Confira a conciliação.`;
      }
      composicaoDespesa = { valorDinheiro: dinheiro, valorPix: pix, valorOutros: 0 };
    } else if (despMeio === 'CAIXA_FISICO' && valNum > balancoSegregado.caixaSaldo + 0.001) {
      alertaSaldoCustodia = `Lançamento registrado com saldo de cofre insuficiente no ERP (${formatCurrency(balancoSegregado.caixaSaldo)} antes do registro). Confira a conciliação.`;
    } else if (despMeio === 'CONTA_BANCARIA' && valNum > balancoSegregado.bancoSaldo + 0.001) {
      alertaSaldoCustodia = `Lançamento registrado com saldo PIX insuficiente no ERP (${formatCurrency(balancoSegregado.bancoSaldo)} antes do registro). Confira a conciliação.`;
    }

    if (!despForma || !despMeio) {
      showToast('Informe obrigatoriamente como o pagamento foi feito e de qual custódia o dinheiro realmente saiu.', 'error');
      return;
    }

    if (alertaSaldoCustodia && !despConfirmarDivergencia) {
      showToast('Leia o alerta de custódia e confirme que o pagamento já ocorreu e que a origem informada é a real antes de registrar.', 'warning');
      return;
    }

    // REC-082 / fail-closed: forma de pagamento e custódia precisam concordar.
    // Antes, a divergência apenas exibia um aviso e permitia gravar a saída na
    // custódia errada (ex.: dinheiro físico debitando o banco, ou PIX debitando o cofre).
    const compatibilidade = validarCompatibilidadeFinanceira(despForma, despMeio);
    if (compatibilidade.incoerente) {
      showToast(
        compatibilidade.alerta || 'Forma de pagamento incompatível com a origem do recurso. Corrija antes de salvar.',
        'error'
      );
      return;
    }

    try {
      let comprovanteUrl: string | undefined = undefined;
      let comprovantePath: string | undefined = undefined;
      let comprovanteNome: string | undefined = undefined;

      if (despComprovanteModo === 'DIGITAL' && despSelectedFile) {
        const uploadRes = await databaseService.uploadComprovante(despSelectedFile, { filialId: currentFilial.id });
        comprovanteUrl = uploadRes.url;
        comprovantePath = uploadRes.path;
        comprovanteNome = despSelectedFile.name;
      }

      await onAddDespesa({
        descricao: despDescricao.trim(),
        fornecedor: despFornecedor.trim() || 'Não Informado',
        categoria: despCategoria,
        subcategoria: 'Geral',
        centroCusto: despCentroCusto,
        valor: valNum,
        data: despData,
        formaPagamento: despForma,
        meioFinanceiro: despMeio,
        composicao: composicaoDespesa,
        filialId: currentFilial.id,
        responsavel: currentUser.name || currentUser.email,
        comprovanteUrl,
        comprovantePath,
        comprovanteNome,
        comprovanteTipo: (despComprovanteModo === 'DIGITAL' && (comprovanteUrl || comprovantePath)) ? 'DIGITAL' : (despComprovanteModo === 'FISICO' ? 'FISICO_ENVELOPE' : 'NENHUM'),
        comprovanteEstado: (despComprovanteModo === 'DIGITAL' && (comprovanteUrl || comprovantePath)) ? 'DIGITAL' : (despComprovanteModo === 'FISICO' ? 'FISICO' : 'AUSENTE'),
        status: 'Efetivado',
        observacoes: [
          `[Origem: ${despMeio === 'MISTO' ? 'Pagamento misto — Caixa Físico + Conta Bancária/PIX' : despMeio === 'CONTA_BANCARIA' ? 'Conta Bancária/PIX' : 'Caixa Físico'}]`,
          alertaSaldoCustodia ? `[PENDENTE_CONCILIACAO_CUSTODIA] ${alertaSaldoCustodia} Confirmação explícita do tesoureiro no registro.` : null
        ].filter(Boolean).join('\n')
      });

      // Reset UX-001 / HML-SED-019
      setDespDescricao('');
      setDespFornecedor('');
      setDespValor('');
      setDespForma('');
      setDespMeio('');
      setDespConfirmarDivergencia(false);
      setDespValorDinheiro('');
      setDespValorPix('');
      setDespData(obterDataSugeridaCompetencia(selectedMonth));
      setDespSelectedFile(null);
      setDespComprovanteModo('DIGITAL');
      setActiveModal(null);
      if (alertaSaldoCustodia) {
        showToast(alertaSaldoCustodia, 'warning');
      } else {
        showToast(`Saída de ${formatCurrency(valNum)} registrada ${despMeio === 'MISTO' ? 'com pagamento misto (cofre + PIX)' : despMeio === 'CONTA_BANCARIA' ? 'na conta bancária/PIX' : 'no cofre'} com sucesso!`);
      }
    } catch (err: any) {
      showToast(`Erro ao registrar saída: ${err.message || err}`, 'error');
    }
  };

  const handleExecutePagarConta = async () => {
    if (!payingConta || isPayingConta) return;

    // HML-V130-FASE3: Validação de Compatibilidade Financeira na quitação
    const compatibilidade = validarCompatibilidadeFinanceira(payingForma, payingMeio);
    if (compatibilidade.incoerente && compatibilidade.alerta) {
      showToast(compatibilidade.alerta, 'warning');
    }

    setIsPayingConta(true);
    try {
      let comprovanteUrl: string | undefined = undefined;
      let comprovantePath: string | undefined = undefined;
      let comprovanteNome: string | undefined = undefined;

      if (payingComprovanteModo === 'DIGITAL' && payingFile) {
        const uploadRes = await databaseService.uploadComprovante(payingFile, { filialId: currentFilial.id });
        comprovanteUrl = uploadRes.url;
        comprovantePath = uploadRes.path;
        comprovanteNome = payingFile.name;
      }

      // 1. Gera a despesa correspondente com meio financeiro explícito
      await onAddDespesa({
        descricao: `Pagamento: ${payingConta.descricao}`,
        fornecedor: payingConta.fornecedor || 'Fornecedor',
        categoria: payingConta.categoria || 'Contas a Pagar',
        subcategoria: 'Contas Fixas',
        centroCusto: 'Operacional',
        valor: payingConta.valor,
        data: new Date().toISOString().split('T')[0],
        formaPagamento: payingForma,
        meioFinanceiro: payingMeio,
        filialId: currentFilial.id,
        responsavel: currentUser.name || currentUser.email,
        comprovanteUrl,
        comprovantePath,
        comprovanteNome,
        comprovanteTipo: (payingComprovanteModo === 'DIGITAL' && (comprovanteUrl || comprovantePath)) ? 'DIGITAL' : (payingComprovanteModo === 'FISICO' ? 'FISICO_ENVELOPE' : 'NENHUM'),
        comprovanteEstado: (payingComprovanteModo === 'DIGITAL' && (comprovanteUrl || comprovantePath)) ? 'DIGITAL' : (payingComprovanteModo === 'FISICO' ? 'FISICO' : 'AUSENTE'),
        status: 'Efetivado',
        observacoes: `Quitação agendada [Origem: ${payingMeio === 'CONTA_BANCARIA' ? 'Conta Bancária/PIX' : 'Caixa Físico'}]`
      });

      // 2. Atualiza a ContaPagar para Pago
      if (onPayContaPagar) {
        await onPayContaPagar(payingConta.id, comprovanteUrl, comprovantePath);
      } else {
        await databaseService.updateContaPagar(payingConta.id, {
          situacao: 'Pago',
          pagoEm: new Date().toISOString().split('T')[0]
        });
      }

      setPayingConta(null);
      setPayingFile(null);
      setPayingForma('PIX');
      setPayingMeio('CONTA_BANCARIA');
      setActiveModal(null);
      showToast(`Conta "${payingConta.descricao}" paga com sucesso via ${payingMeio === 'CONTA_BANCARIA' ? 'Bancário/PIX' : 'Caixa Físico'}!`);
    } catch (err: any) {
      showToast(`Erro ao quitar conta: ${err.message || err}`, 'error');
    } finally {
      setIsPayingConta(false);
    }
  };

  const handleExecuteRegularizacao = async () => {
    if (!regularizingDespesa) return;

    try {
      if (regularizingFile) {
        const uploadRes = await databaseService.uploadComprovante(regularizingFile, { filialId: currentFilial.id });
        await databaseService.updateDespesaComprovanteEstado(regularizingDespesa.id, 'DIGITAL', {
          novoTipo: 'DIGITAL',
          comprovanteUrl: uploadRes.url,
          comprovantePath: uploadRes.path,
          comprovanteNome: regularizingFile.name
        });
        regularizingDespesa.comprovanteEstado = 'DIGITAL';
        regularizingDespesa.comprovanteUrl = uploadRes.url;
        regularizingDespesa.comprovantePath = uploadRes.path;
        regularizingDespesa.comprovanteNome = regularizingFile.name;
        regularizingDespesa.comprovanteTipo = 'DIGITAL';
        regularizingDespesa.motivoDevolucao = undefined;
        showToast('Comprovante digital regularizado com sucesso!');
      } else {
        await databaseService.updateDespesaComprovanteEstado(regularizingDespesa.id, 'FISICO', {
          novoTipo: 'FISICO_ENVELOPE'
        });
        regularizingDespesa.comprovanteEstado = 'FISICO';
        regularizingDespesa.comprovanteTipo = 'FISICO_ENVELOPE';
        regularizingDespesa.motivoDevolucao = undefined;
        showToast('Comprovante marcado como envelope físico!');
      }

      setRegularizingDespesa(null);
      setRegularizingFile(null);
    } catch (err: any) {
      showToast(`Erro na regularização: ${err.message || err}`, 'error');
    }
  };

  const handleSendPrestacaoDireta = async () => {
    if (pendencias.despesasAusentes.length > 0) {
      showToast('Envio bloqueado: existem comprovantes pendentes. Regularize os comprovantes antes de enviar a prestação para a Sede.', 'error');
      return;
    }

    try {
      await onAddPrestacao({
        filialId: currentFilial.id,
        mesReferencia: selectedMonth,
        totalReceitas,
        totalDespesas,
        saldo: saldoMes,
        enviadoPor: currentUser.name || currentUser.email,
        observacoes: `Enviada via Tesouraria Fácil por ${currentUser.name || currentUser.email}`
      });

      const key = `${currentFilial.id}_${selectedMonth}`;
      setLocalPrestacoesOverrides(prev => {
        const next = { ...prev };
        delete next[key];
        return next;
      });

      showToast(`Prestação de ${selectedMonth} enviada com sucesso para a Sede Administrativa!`);
      setActiveModal(null);
    } catch (err: any) {
      showToast(`Falha ao enviar prestação: ${err.message || err}`, 'error');
    }
  };

  const handleConfirmarRetificacaoCompetencia = async () => {
    if (!retificacaoCompetenciaForm.password.trim()) {
      showToast('Digite sua senha para autenticar a solicitação formal de retificação.', 'warning');
      return;
    }

    if (retificacaoCompetenciaForm.justificativa.trim().length < 10) {
      showToast('O motivo da retificação é estritamente obrigatório (mínimo de 10 caracteres).', 'warning');
      return;
    }

    if (retificacaoCompetenciaForm.descricaoAlteracao.trim().length < 10) {
      showToast('A descrição da alteração pretendida é estritamente obrigatória (mínimo de 10 caracteres).', 'warning');
      return;
    }

    const currentGov = filialPrestacaoDoMes?.governancaDirigente || { cienciaStatus: 'Pendente', aprovacaoStatus: 'Pendente' };
    const solicitacoes = currentGov.solicitacoesReabertura || [];

    const novaSolicitacao: ReaberturaPrestacaoRequest = {
      id: `sol_retif_${currentFilial.id}_${selectedMonth}_${Date.now()}`,
      solicitadoPor: currentUser.name,
      cargo: currentUser.role,
      dataHora: new Date().toLocaleString('pt-BR'),
      justificativa: `[Motivo: ${retificacaoCompetenciaForm.justificativa.trim()}] [Alteração Pretendida: ${retificacaoCompetenciaForm.descricaoAlteracao.trim()}]`,
      status: 'Pendente'
    };

    const updatedGov: DirigenteGovernancaState = {
      ...currentGov,
      solicitacoesReabertura: [...solicitacoes, novaSolicitacao]
    };

    if (filialPrestacaoDoMes) {
      await databaseService.updatePrestacao(filialPrestacaoDoMes.id, {
        governancaDirigente: updatedGov
      });

      setLocalPrestacoesOverrides(prev => ({
        ...prev,
        [`${currentFilial.id}_${selectedMonth}`]: {
          ...filialPrestacaoDoMes,
          governancaDirigente: updatedGov
        }
      }));
    }

    databaseService.addAuditoriaLog({
      usuario: currentUser.name,
      role: currentUser.role,
      data: new Date().toISOString().split('T')[0],
      hora: new Date().toTimeString().split(' ')[0],
      ip: '127.0.0.1',
      acao: `Solicitação Formal de Retificação de Competência Fechada registrada para ${currentFilial.name} (${selectedMonth}) - versão pretendida v${versaoVigente + 1}.`,
      eventCode: 'SOLICITACAO_RETIFICACAO_COMPETENCIA',
      origin: 'WEB',
      filialId: currentFilial.id,
      motivo: `Motivo: ${retificacaoCompetenciaForm.justificativa.trim()} | Alteração Pretendida: ${retificacaoCompetenciaForm.descricaoAlteracao.trim()}`
    });

    setShowModalRetificacaoCompetencia(false);
    setRetificacaoCompetenciaForm({ password: '', justificativa: '', descricaoAlteracao: '' });
    showToast(`Solicitação de retificação formal (v${versaoVigente + 1}) enviada com sucesso para homologação da Sede!`, 'success');
  };

  const handleSavePatrimonioRapido = async (e: React.FormEvent) => {
    e.preventDefault();
    const valNum = parseFloat(patValor.replace(',', '.')) || 0;
    if (!patDescricao.trim()) {
      showToast('Informe a descrição do bem.', 'warning');
      return;
    }

    if (patFile) {
      const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'];
      if (!ALLOWED.includes(patFile.type)) {
        showToast('Apenas imagens JPG, PNG e WEBP são aceitas para fotos de bens patrimoniais.', 'error');
        return;
      }
      if (patFile.size > 5 * 1024 * 1024) {
        showToast('A fotografia não pode exceder 5 MB.', 'error');
        return;
      }
    }

    try {
      const hoje = new Date().toISOString().split('T')[0];
      const isAvaliado = patEstadoConservacao !== 'Não avaliado';
      const avaliacaoData = isAvaliado ? hoje : undefined;
      const avaliadorNome = isAvaliado ? (currentUser.name || currentUser.email) : undefined;

      const patPayload: Omit<Patrimonio, 'id' | 'codigoPatrimonial' | 'criadoEm'> = {
        descricao: patDescricao.trim(),
        categoria: patCategoria,
        valorAquisicao: valNum,
        dataAquisicao: hoje,
        situacao: 'Ativo',
        filialId: currentFilial.id,
        departamento: patDepartamento,
        responsavel: currentUser.name || currentUser.email,
        estadoConservacao: patEstadoConservacao,
        dataUltimaAvaliacao: avaliacaoData,
        avaliadoPor: avaliadorNome,
        observacoes: 'Cadastrado via Tesouraria Fácil 2.0'
      };

      if (onAddPatrimonio) {
        await onAddPatrimonio(patPayload, patFile || undefined);
      } else {
        await databaseService.addPatrimonio(patPayload, patFile || undefined);
      }

      setPatDescricao('');
      setPatValor('');
      setPatEstadoConservacao('Não avaliado');
      setPatFile(null);
      setPatFotoPreview(null);
      setPatrimonioTab('LISTA');
      showToast(`Bem patrimonial "${patDescricao}" cadastrado com sucesso!`, 'success');
    } catch (err: any) {
      console.error('Erro ao cadastrar patrimônio:', err);
      showToast(`Erro ao cadastrar patrimônio: ${err.message || err}`, 'error');
    }
  };

  const handleAppendFotoPatrimonio = async (file: File) => {
    if (!selectedPatrimonioModal) return;

    // Regra de Isolamento por Congregação / Autorização
    const userFilial = currentFilial.id;
    const isSedeOrAdmin = currentUser.role === 'ADMIN' || currentUser.role === 'ADMIN_GERAL' || userFilial === 'SEDE';
    if (!isSedeOrAdmin && selectedPatrimonioModal.filialId !== userFilial) {
      showToast('Acesso Negado: Não é permitido adicionar fotografia a patrimônio de outra congregação.', 'error');
      return;
    }

    const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'];
    if (!ALLOWED.includes(file.type)) {
      showToast('Apenas imagens JPG, PNG e WEBP são aceitas para fotos de bens patrimoniais.', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('A fotografia não pode exceder 5 MB.', 'error');
      return;
    }

    setIsUploadingPatrimonioFoto(true);
    try {
      showToast('Enviando fotografia...');
      const novaFoto = await databaseService.addPatrimonioFoto(
        selectedPatrimonioModal.id,
        selectedPatrimonioModal.filialId,
        file,
        currentUser.name || currentUser.email
      );

      const fotosAtuais = selectedPatrimonioModal.fotos || [];
      const novaListaFotos = [novaFoto, ...fotosAtuais.filter(f => f.id !== novaFoto.id)];

      setSelectedPatrimonioModal(prev => {
        if (!prev) return null;
        return {
          ...prev,
          fotos: novaListaFotos,
          fotoUrl: novaFoto.fotoUrl,
          fotoPath: novaFoto.storagePath
        };
      });
      setActiveFotoIndex(0); // A nova foto anexada torna-se imediatamente a foto ativa

      // Atualiza também na lista mestre para que o bem mantenha a foto ao fechar e reabrir
      if (onUpdatePatrimonio) {
        onUpdatePatrimonio(selectedPatrimonioModal.id, {
          fotos: novaListaFotos,
          fotoUrl: novaFoto.fotoUrl,
          fotoPath: novaFoto.storagePath
        });
      }

      showToast('Fotografia anexada com sucesso ao patrimônio!', 'success');
    } catch (err: any) {
      console.error('Erro ao adicionar foto ao patrimônio:', err);
      showToast(err.message || 'Falha ao anexar fotografia.', 'error');
    } finally {
      setIsUploadingPatrimonioFoto(false);
    }
  };

  const handleOpenPatrimonioModal = async (bem: Patrimonio) => {
    setSelectedPatrimonioModal(bem);
    setModalFotosError(null);
    setActiveFotoIndex(0);
    setIsEnlargedViewerOpen(false);

    // Busca SEMPRE as fotos atualizadas com signed URLs privativas sob demanda ao abrir a Ficha de Tombamento
    setIsLoadingModalFotos(true);
    try {
      const fotosAtualizadas = await databaseService.getPatrimonioFotos(bem.id);
      if (fotosAtualizadas && fotosAtualizadas.length > 0) {
        const primeiraFotoUrl = fotosAtualizadas[0].fotoUrl;
        setSelectedPatrimonioModal(prev => {
          if (!prev || prev.id !== bem.id) return prev;
          return {
            ...prev,
            fotos: fotosAtualizadas,
            fotoUrl: primeiraFotoUrl,
            fotoPath: fotosAtualizadas[0].storagePath
          };
        });

        // Atualiza também na lista principal para sincronização contínua
        if (onUpdatePatrimonio) {
          onUpdatePatrimonio(bem.id, {
            fotos: fotosAtualizadas,
            fotoUrl: primeiraFotoUrl,
            fotoPath: fotosAtualizadas[0].storagePath
          });
        }
      } else {
        setSelectedPatrimonioModal(prev => {
          if (!prev || prev.id !== bem.id) return prev;
          return {
            ...prev,
            fotos: [],
            fotoUrl: undefined,
            fotoPath: undefined
          };
        });
      }
    } catch (err: any) {
      console.warn('Erro ao obter signed URLs para o patrimônio:', err);
      setModalFotosError('Não foi possível carregar a imagem assinada.');
    } finally {
      setIsLoadingModalFotos(false);
    }
  };

  const handleImageError = async (targetIndex?: number) => {
    if (!selectedPatrimonioModal) return;
    const targetFotos = selectedPatrimonioModal.fotos || [];
    const idx = typeof targetIndex === 'number' ? targetIndex : activeFotoIndex;
    const targetFoto = targetFotos[idx];
    const path = targetFoto?.storagePath || selectedPatrimonioModal.fotoPath;
    if (!path) {
      setModalFotosError('Fotografia não encontrada.');
      return;
    }
    // Tenta renovar a signed URL sob demanda
    try {
      const novaSignedUrl = await databaseService.refreshPatrimonioSignedUrl(path);
      if (novaSignedUrl) {
        setSelectedPatrimonioModal(prev => {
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
        setModalFotosError(null);
      } else {
        setModalFotosError('Assinatura da fotografia expirada ou inacessível.');
      }
    } catch {
      setModalFotosError('Falha ao autenticar acesso à fotografia.');
    }
  };

  // Resolução da lista completa de fotos da ficha e foto ativa atual
  const modalFotos: PatrimonioFoto[] = useMemo(() => {
    if (selectedPatrimonioModal?.fotos && selectedPatrimonioModal.fotos.length > 0) {
      return selectedPatrimonioModal.fotos;
    }
    if (selectedPatrimonioModal?.fotoUrl) {
      return [{
        id: 'foto-unica',
        patrimonioId: selectedPatrimonioModal.id,
        igrejaId: selectedPatrimonioModal.filialId,
        storagePath: selectedPatrimonioModal.fotoPath || '',
        fotoUrl: selectedPatrimonioModal.fotoUrl,
        criadoEm: ''
      }];
    }
    return [];
  }, [selectedPatrimonioModal]);

  const safeActiveFotoIndex = Math.min(Math.max(0, activeFotoIndex), Math.max(0, modalFotos.length - 1));
  const activeFoto = modalFotos[safeActiveFotoIndex];

  // Atalhos de teclado no visualizador ampliado (←, →, Esc)
  useEffect(() => {
    if (!isEnlargedViewerOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsEnlargedViewerOpen(false);
      } else if (e.key === 'ArrowLeft') {
        setActiveFotoIndex(prev => prev > 0 ? prev - 1 : modalFotos.length - 1);
      } else if (e.key === 'ArrowRight') {
        setActiveFotoIndex(prev => prev < modalFotos.length - 1 ? prev + 1 : 0);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isEnlargedViewerOpen, modalFotos.length]);

  const handleImprimirPatrimonio = () => {
    try {
      PrintService.printElement('relatorio-patrimonio-print-container', `Relatório Patrimonial - ${currentFilial.name}`, 'portrait');
      showToast('Gerando visualização de impressão A4 do Inventário Patrimonial...');
    } catch (err: any) {
      showToast(`Falha na impressão: ${err.message || err}`, 'error');
    }
  };

  const handleSendAjuda = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ajudaMensagem.trim()) {
      showToast('Por favor, descreva sua dúvida ou solicitação.', 'warning');
      return;
    }

    try {
      const novoChamado = {
        id: `CHAM-${String(Date.now()).slice(-4)}`,
        data: new Date().toISOString().split('T')[0],
        assunto: ajudaAssunto,
        mensagem: ajudaMensagem.trim(),
        status: 'PENDENTE' as const
      };

      const updated = [novoChamado, ...chamadosList];
      setChamadosList(updated);
      localStorage.setItem(`st_chamados_${currentFilial.id}`, JSON.stringify(updated));

      await databaseService.addAuditoriaLog({
        usuario: currentUser.name || currentUser.email,
        role: currentUser.role,
        data: new Date().toISOString().split('T')[0],
        hora: new Date().toTimeString().split(' ')[0],
        ip: '127.0.0.1',
        acao: `DÚVIDA / SUPORTE TESOURARIA FÁCIL: [${ajudaAssunto}] ${ajudaMensagem.trim()}`,
        filialId: currentFilial.id
      });

      setAjudaMensagem('');
      setAjudaTab('CHAMADOS');
      showToast('Sua solicitação foi registrada e enviada para a Tesouraria Geral Sede!');
    } catch (err: any) {
      showToast(`Erro ao enviar solicitação: ${err.message || err}`, 'error');
    }
  };

  const handleImprimirREP008 = () => {
    try {
      PrintService.printElement('relatorio-rep008-print-container', `REP-008 - Prestação Mensal ${selectedMonth} - ${currentFilial.name}`, 'portrait');
      showToast('Gerando visualização de impressão A4 do REP-008...');
    } catch (err: any) {
      showToast(`Falha na impressão: ${err.message || err}`, 'error');
    }
  };

  const handleImprimirREP016 = () => {
    try {
      PrintService.printElement('relatorio-sede-proprio-print-container', `REP-016 - Movimentação Própria da Sede - ${selectedMonth}`, 'portrait');
      showToast('Gerando visualização de impressão A4 do REP-016...');
    } catch (err: any) {
      showToast(`Falha na impressão: ${err.message || err}`, 'error');
    }
  };

  const handleExecutarFechamentoSede = async () => {
    try {
      setLoadingFechamentoSede(true);
      setFechamentoSedeErro(null);
      await databaseService.fecharCompetenciaUnidade({
        unidadeId: 'SEDE',
        competencia: selectedMonth,
        fechadoPor: currentUser.name || 'Tesouraria Geral da Sede',
        saldoInicialTransportado: custodiaInicialTransportada.total,
        composicaoCustodiaFinal: {
          caixa: balancoSegregado.caixaSaldo,
          banco: balancoSegregado.bancoSaldo
        }
      });
      setFechamentoUpdateCounter(c => c + 1);
      setFechamentoSedeSucesso('Fechamento da competência executado com sucesso pela Tesouraria Geral!');
      showToast('Fechamento da Sede executado com sucesso!');
    } catch (err: any) {
      setFechamentoSedeErro(err.message || 'Erro ao executar fechamento financeiro da Sede.');
      showToast(err.message || 'Erro no fechamento da Sede', 'error');
    } finally {
      setLoadingFechamentoSede(false);
    }
  };

  const handleRegistrarVistoPresidente = async () => {
    try {
      setLoadingFechamentoSede(true);
      setFechamentoSedeErro(null);
      await databaseService.registrarVistoPresidenteSede({
        competencia: selectedMonth,
        usuario: currentUser.name || 'Pastor Presidente',
        papel: 'PASTOR'
      });
      setFechamentoUpdateCounter(c => c + 1);
      setFechamentoSedeSucesso('Visto formal do Pastor Presidente registrado com sucesso!');
      showToast('Visto do Pastor Presidente registrado!');
    } catch (err: any) {
      setFechamentoSedeErro(err.message || 'Erro ao registrar visto do Pastor Presidente.');
      showToast(err.message || 'Erro no visto do Pastor Presidente', 'error');
    } finally {
      setLoadingFechamentoSede(false);
    }
  };

  const handleRegistrarParecerConselhoFiscal = async (situacao: 'FAVORAVEL' | 'FAVORAVEL_COM_RESSALVAS' | 'DEVOLVIDO') => {
    try {
      setLoadingFechamentoSede(true);
      setFechamentoSedeErro(null);
      await databaseService.registrarParecerConselhoFiscalSede({
        competencia: selectedMonth,
        situacao,
        usuario: currentUser.name || 'Conselho Fiscal',
        papel: 'CONSELHO_FISCAL',
        observacoes: observacaoConselhoFiscal.trim() || undefined
      });
      setFechamentoUpdateCounter(c => c + 1);
      const msg = situacao === 'DEVOLVIDO' 
        ? 'Fechamento devolvido para retificação pela Tesouraria Geral.' 
        : 'Parecer do Conselho Fiscal homologado com sucesso!';
      setFechamentoSedeSucesso(msg);
      showToast(msg);
    } catch (err: any) {
      setFechamentoSedeErro(err.message || 'Erro ao registrar parecer do Conselho Fiscal.');
      showToast(err.message || 'Erro no parecer do Conselho Fiscal', 'error');
    } finally {
      setLoadingFechamentoSede(false);
    }
  };

  const handleImprimirExtrato = () => {
    try {
      const sufixoFiltro = 
        extratoTipoFiltro === 'TODOS' ? 'Completo' :
        extratoTipoFiltro === 'ENTRADA' ? 'Entradas' :
        extratoTipoFiltro === 'SAIDA' ? 'Saídas' : 'Dízimos';
      PrintService.printElement(
        'relatorio-extrato-print-container',
        `Extrato Financeiro (${sufixoFiltro}) - ${selectedMonth} - ${currentFilial.name}`,
        'portrait'
      );
      showToast('Gerando visualização de impressão A4 do Extrato Filtrado...');
    } catch (err: any) {
      showToast(`Falha na impressão: ${err.message || err}`, 'error');
    }
  };

  const handleSaveRepasseSede = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ledgerCreditoConfirmado) {
      showToast('Operação bloqueada: ledger de créditos não confirmado. Atualize a tela após restabelecer a conexão.', 'error');
      return;
    }
    if (isSubmittingRepasse) return; // Anti-reentrância / Idempotência E-049

    const isAdiant = isAdiantamentoRepasse === true;
    if (!isAdiant && repasseCalculo.repasseAPagar <= 0.01) {
      showToast('Repasse já liquidado: não há valor corrente a transferir nesta competência.', 'warning');
      return;
    }

    const valNum = parseFloat(repasseValorInput.replace(',', '.'));
    if (!valNum || valNum <= 0) {
      showToast('Por favor, informe um valor válido para a transferência do repasse.', 'warning');
      return;
    }
    if (!isAdiant && valNum - repasseCalculo.repasseAPagar > 0.01) {
      showToast('Valor acima do saldo restante do repasse. Registre somente o valor ainda devido.', 'warning');
      return;
    }

    try {
      setIsSubmittingRepasse(true);
      let comprovanteUrl: string | undefined = undefined;
      let comprovantePath: string | undefined = undefined;
      let comprovanteNome: string | undefined = undefined;

      if (repasseModo === 'DIGITAL' && repasseFile) {
        const uploadRes = await databaseService.uploadComprovante(repasseFile, { filialId: currentFilial.id });
        comprovanteUrl = uploadRes.url;
        comprovantePath = uploadRes.path;
        comprovanteNome = repasseFile.name;
      }

      await onAddDespesa({
        descricao: isAdiant
          ? 'Adiantamento de Repasse Regimental para Competências Futuras'
          : `Repasse Institucional Regimental (30%) — Competência ${selectedMonth} — Contraparte: Sede / Matriz (AD Brás PB) - ${repasseForma}`,
        fornecedor: 'AD Brás Paraíba (Igreja Sede do Campo)',
        categoria: 'Repasse Institucional à Sede',
        subcategoria: isAdiant ? 'Adiantamento de Quota Regimental' : 'Quota Regimental 30%',
        centroCusto: 'Administrativo',
        valor: valNum,
        data: new Date().toISOString().split('T')[0],
        formaPagamento: repasseForma,
        meioFinanceiro: (repasseForma === 'PIX' || repasseForma === 'Transferência Bancária' || repasseForma === 'Depósito Bancário') ? 'CONTA_BANCARIA' : 'CAIXA_FISICO',
        filialId: currentFilial.id,
        responsavel: currentUser.name || currentUser.email,
        comprovanteUrl,
        comprovantePath,
        comprovanteNome,
        comprovanteTipo: (repasseModo === 'DIGITAL' && (comprovanteUrl || comprovantePath)) ? 'DIGITAL' : (repasseModo === 'FISICO' ? 'FISICO_ENVELOPE' : 'NENHUM'),
        comprovanteEstado: (repasseModo === 'DIGITAL' && (comprovanteUrl || comprovantePath)) ? 'DIGITAL' : (repasseModo === 'FISICO' ? 'FISICO' : 'AUSENTE'),
        status: 'Efetivado',
        isExecucaoRepassePendente: isAdiant ? undefined : true,
        competenciaOrigemRepasse: isAdiant ? undefined : selectedMonth,
        isAdiantamentoRepasse: isAdiant ? true : undefined
      });

      setRepasseValorInput('');
      setIsAdiantamentoRepasse(false);
      setRepasseFile(null);
      setActiveModal(null);
      showToast(isAdiant 
        ? `Adiantamento de Repasse Regimental (${formatCurrency(valNum)}) registrado com sucesso! Crédito disponível gerado.` 
        : `Transferência de Repasse (${formatCurrency(valNum)}) registrada com sucesso no ERP!`
      );
    } catch (err: any) {
      showToast(`Erro ao registrar repasse: ${err.message || err}`, 'error');
    } finally {
      setIsSubmittingRepasse(false);
    }
  };

  const handleExecutarRepassePendente = async (itemPendente: { competencia: string; repasseAPagar: number; repasseDevido: number }) => {
    if (isSubmittingRepasse) return;
    try {
      setIsSubmittingRepasse(true);
      await databaseService.executarRepassePendente({
        filialOrigemId: currentFilial.id,
        filialOrigemNome: currentFilial.name || currentFilial.id,
        mesReferencia: itemPendente.competencia,
        valor: itemPendente.repasseAPagar,
        meio: 'CONTA_BANCARIA',
        formaPagamento: 'PIX',
        comprovanteTipo: 'DIGITAL',
        comprovanteEstado: 'VALIDADO',
        usuarioId: currentUser.id || 'usr_tesoureiro',
        usuarioNome: currentUser.name || currentUser.email || 'Tesoureiro Local',
        usuarioRole: currentUser.role || 'TESOUREIRO',
        parecer: `Quitação do Repasse Institucional Regimental (30%) referente à competência ${itemPendente.competencia} via execução de pendência. Prestação homologada mantida 100% íntegra.`
      });
      showToast(`Repasse Institucional Regimental (30%) da competência ${itemPendente.competencia} (${formatCurrency(itemPendente.repasseAPagar)}) executado e quitado com sucesso!`);
      
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('storage'));
      }
      await carregarRepassesSede();
    } catch (err: any) {
      showToast(err.message || 'Erro ao executar repasse pendente', 'error');
    } finally {
      setIsSubmittingRepasse(false);
    }
  };

  // ==========================================
  // JORNADA DE GOVERNANÇA: DAR CIÊNCIA & DEVOLVER (ETAPA 3)
  // ==========================================
  const handleDarCienciaDirigente = async () => {
    setSubmittingGovernanca(true);
    try {
      const dataHoraIso = new Date().toISOString();
      const dataHoraFormatada = new Date().toLocaleString('pt-BR');
      const dirigenteNome = currentUser.name || currentUser.email;

      const assinatura: AssinaturaDigitalInstitucional = {
        nome: dirigenteNome,
        cargo: 'Dirigente Local',
        usuario: currentUser.email,
        dataHora: dataHoraFormatada,
        unidadeId: currentFilial.id,
        deviceId: 'PWA-LOCAL',
        sessionId: crypto.randomUUID(),
        origem: 'WEB',
        dispositivo: typeof navigator !== 'undefined' ? navigator.userAgent : 'Web Browser'
      };

      const key = `${currentFilial.id}_${selectedMonth}`;
      if (filialPrestacaoDoMes) {
        const updatedGovernanca: DirigenteGovernancaState = {
          ...(filialPrestacaoDoMes.governancaDirigente || {
            aprovacaoStatus: 'Pendente'
          }),
          cienciaStatus: 'Ciência Concedida',
          cienciaAssinatura: assinatura,
          parecerDirigente: cienciaObservacao.trim() || 'Ciência formal concedida pelo Dirigente Local sem ressalvas.',
          resultadoConferencia: filialPrestacaoDoMes.governancaDirigente?.resultadoConferencia
        };

        const updatedFields = {
          vistoDirigenteLocal: true,
          dataVistoDirigente: dataHoraIso,
          dirigenteNomeVisto: dirigenteNome,
          governancaDirigente: updatedGovernanca,
          situacao: (filialPrestacaoDoMes.situacao === 'Em elaboração' ? 'Em análise' : filialPrestacaoDoMes.situacao) as any
        };

        await databaseService.updatePrestacao(filialPrestacaoDoMes.id, updatedFields);

        const updatedPrestacao: PrestacaoContas = {
          ...filialPrestacaoDoMes,
          ...updatedFields
        };
        setLocalPrestacoesOverrides(prev => ({ ...prev, [key]: updatedPrestacao }));
      } else {
        const novaPrestacao = await databaseService.addPrestacao({
          filialId: currentFilial.id,
          mesReferencia: selectedMonth,
          totalReceitas,
          totalDespesas,
          saldo: saldoMes,
          enviadoPor: dirigenteNome,
          enviadoEm: dataHoraIso,
          status: 'Pendente',
          vistoDirigenteLocal: true,
          dataVistoDirigente: dataHoraIso,
          dirigenteNomeVisto: dirigenteNome,
          situacao: 'Em análise',
          governancaDirigente: {
            cienciaStatus: 'Ciência Concedida',
            cienciaAssinatura: assinatura,
            aprovacaoStatus: 'Pendente',
            parecerDirigente: cienciaObservacao.trim() || 'Ciência formal concedida pelo Dirigente Local sem ressalvas.'
          },
          observacoes: `Ciência formal concedida pelo Dirigente Local: ${dirigenteNome}`
        });

        setLocalPrestacoesOverrides(prev => ({ ...prev, [key]: novaPrestacao }));
      }

      await databaseService.addAuditoriaLog({
        data: new Date().toISOString().split('T')[0],
        hora: new Date().toTimeString().split(' ')[0],
        usuario: dirigenteNome,
        role: 'DIRIGENTE_LOCAL',
        ip: '127.0.0.1 (WEB/PWA)',
        acao: `[ADBRAS.DIRIGENTE.CIENCIA] Ciência formal da prestação de ${selectedMonth} concedida pelo Dirigente Local (${dirigenteNome}) na congregação ${currentFilial.name}.`,
        filialId: currentFilial.id
      });

      setShowCienciaConfirmModal(false);
      setCienciaObservacao('');
      showToast(`Ciência da prestação de ${selectedMonth} registrada com sucesso!`, 'success');
    } catch (err: any) {
      showToast(`Erro ao registrar ciência: ${err.message || err}`, 'error');
    } finally {
      setSubmittingGovernanca(false);
    }
  };

  const handleDevolverParaCorrecao = async () => {
    if (!devolucaoMotivo.trim() || devolucaoMotivo.trim().length < 8) {
      showToast('Por favor, informe uma justificativa clara (mínimo 8 caracteres) para orientação do Tesoureiro.', 'warning');
      return;
    }

    setSubmittingGovernanca(true);
    try {
      const dataHoraIso = new Date().toISOString();
      const dirigenteNome = currentUser.name || currentUser.email;
      const motivoTexto = devolucaoMotivo.trim();
      const key = `${currentFilial.id}_${selectedMonth}`;

      if (filialPrestacaoDoMes) {
        const updatedGovernanca: DirigenteGovernancaState = {
          ...(filialPrestacaoDoMes.governancaDirigente || {
            aprovacaoStatus: 'Reprovado'
          }),
          cienciaStatus: 'Pendente',
          resultadoConferencia: 'Devolvo para correção',
          motivoReprovacao: motivoTexto,
          parecerDirigente: `Devolvido para correção pelo Dirigente: ${motivoTexto}`
        };

        const updatedFields = {
          vistoDirigenteLocal: false,
          dataVistoDirigente: undefined,
          situacao: 'Rejeitada / Devolvida' as const,
          status: 'Rejeitado' as const,
          governancaDirigente: updatedGovernanca,
          observacoes: `Devolvida para correção por ${dirigenteNome}: ${motivoTexto}`
        };

        await databaseService.updatePrestacao(filialPrestacaoDoMes.id, updatedFields);

        const updatedPrestacao: PrestacaoContas = {
          ...filialPrestacaoDoMes,
          ...updatedFields
        };
        setLocalPrestacoesOverrides(prev => ({ ...prev, [key]: updatedPrestacao }));
      } else {
        const novaPrestacao = await databaseService.addPrestacao({
          filialId: currentFilial.id,
          mesReferencia: selectedMonth,
          totalReceitas,
          totalDespesas,
          saldo: saldoMes,
          enviadoPor: dirigenteNome,
          enviadoEm: dataHoraIso,
          vistoDirigenteLocal: false,
          situacao: 'Rejeitada / Devolvida',
          status: 'Rejeitado',
          governancaDirigente: {
            cienciaStatus: 'Pendente',
            aprovacaoStatus: 'Reprovado',
            resultadoConferencia: 'Devolvo para correção',
            motivoReprovacao: motivoTexto,
            parecerDirigente: `Devolvido para correção pelo Dirigente: ${motivoTexto}`
          },
          observacoes: `Devolvida para correção por ${dirigenteNome}: ${motivoTexto}`
        });

        setLocalPrestacoesOverrides(prev => ({ ...prev, [key]: novaPrestacao }));
      }

      databaseService.addAuditoriaLog({
        data: new Date().toISOString().split('T')[0],
        hora: new Date().toTimeString().split(' ')[0],
        usuario: dirigenteNome,
        role: 'DIRIGENTE_LOCAL',
        ip: '127.0.0.1 (WEB/PWA)',
        acao: `[ADBRAS.DIRIGENTE.DEVOLUCAO] Prestação de ${selectedMonth} devolvida ao Tesoureiro pelo Dirigente (${dirigenteNome}). Motivo: "${motivoTexto}".`,
        filialId: currentFilial.id
      });

      setShowDevolucaoModal(false);
      setDevolucaoMotivo('');
      showToast(`Prestação devolvida ao Tesoureiro Local para saneamento das pendências.`, 'warning');
    } catch (err: any) {
      showToast(`Erro ao devolver prestação: ${err.message || err}`, 'error');
    } finally {
      setSubmittingGovernanca(false);
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-28 space-y-6 text-slate-800 dark:text-slate-100 font-sans">
      
      {/* Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className={`fixed top-5 right-5 z-[100] px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 font-medium text-sm border ${
              toastType === 'success' ? 'bg-emerald-800 text-white border-emerald-500/30' :
              toastType === 'warning' ? 'bg-amber-800 text-white border-amber-500/30' :
              'bg-rose-800 text-white border-rose-500/30'
            }`}
          >
            {toastType === 'success' && <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" />}
            {toastType === 'warning' && <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0" />}
            {toastType === 'error' && <AlertCircle className="w-5 h-5 text-rose-300 shrink-0" />}
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* HEADER INSTITUCIONAL DO PAINEL DA CONGREGAÇÃO */}
      <header className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider border flex items-center gap-1 ${
              isDirigente 
                ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200/60 dark:border-amber-800/60' 
                : 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200/60 dark:border-indigo-800/60'
            }`}>
              {isDirigente ? <ShieldCheck className="w-3 h-3 text-amber-600 dark:text-amber-400" /> : <Sparkles className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />}
              {isDirigente ? 'Governança & Fé Pública Institucional' : (isSedeFilial ? 'Painel Operacional da Sede' : 'Painel Operacional da Tesouraria')}
            </span>
            <span className="text-xs text-slate-400 dark:text-slate-500">•</span>
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              {currentFilial.name}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1 tracking-tight">
            {isDirigente ? (isSedeFilial ? 'Painel da Sede' : 'Minha Congregação') : (isSedeFilial ? 'Tesouraria da Sede' : 'Tesouraria Fácil')}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isDirigente ? (
              <>Olá, <strong className="text-slate-700 dark:text-slate-200">{currentUser.name}</strong>. Aqui está a posição consolidada da sua congregação para conferência e acompanhamento institucional.</>
            ) : isSedeFilial || isSedeUser ? (
              <>Olá, <strong className="text-slate-700 dark:text-slate-200">{currentUser.name}</strong>. Aqui está o resumo das atividades financeiras e operacionais da Sede.</>
            ) : (
              <>Olá, <strong className="text-slate-700 dark:text-slate-200">{currentUser.name}</strong>. Aqui está o resumo das atividades operacionais da sua congregação.</>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-stretch sm:self-auto justify-between sm:justify-end">
          {/* Seletor de Mês */}
          <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300">
            <Calendar className="w-3.5 h-3.5 text-slate-500" />
            <input 
              type="month" 
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-transparent border-none outline-none font-bold text-slate-800 dark:text-slate-200 cursor-pointer"
            />
          </div>

          {/* Painel de Homologação de Retificações (HML-V14-FASE-C) */}
          {(currentUser.role === 'ADMIN' || currentUser.role === 'PASTOR' || currentUser.filialId === 'SEDE' || currentFilial.isSede) && (
            <button
              id="btn-homologacoes-retificacao"
              onClick={() => setActiveModal('HOMOLOGACOES_RETIFICACAO')}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 rounded-2xl transition border border-amber-500/30 cursor-pointer"
              title="Painel de Homologação de Retificações Financeiras (Sede)"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span className="hidden sm:inline">Homologações</span>
              {totalRetificacoesPendentes > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-amber-500 text-slate-950">
                  {totalRetificacoesPendentes}
                </span>
              )}
            </button>
          )}

          {/* Acesso à visão consolidada do Campo apenas para administradores/sede */}
          {onSwitchToErpCompleto && (currentUser.role === 'ADMIN' || currentUser.role === 'PASTOR' || currentUser.filialId === 'SEDE') && (
            <button
              onClick={onSwitchToErpCompleto}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-2xl transition border border-slate-200 dark:border-slate-700 cursor-pointer shadow-2xs"
              title="Acessar Gestão Consolidada do Campo / Painel Executivo"
            >
              <Building2 className="w-3.5 h-3.5 text-indigo-500" />
              <span className="hidden sm:inline">🌐 Gestão do Campo</span>
            </button>
          )}
        </div>
      </header>

      {/* ========================================================================= */}
      {/* SEPARAÇÃO ARQUITETURAL: DIRIGENTE (GOVERNANÇA) vs TESOUREIROS (OPERAÇÃO)  */}
      {/* ========================================================================= */}
      {isDirigente ? (
        /* ------------------------------------------------------------------------- */
        /* CAMADA DIRIGENTE: ACOMPANHAR → CONFERIR → DAR CIÊNCIA → DEVOLVER          */
        /* ------------------------------------------------------------------------- */
        <div className="space-y-6">
          {/* 1. PAINEL DE GOVERNANÇA: MINHA CONGREGAÇÃO */}
          <section className="bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 border border-slate-800 rounded-3xl p-5 sm:p-6 text-white shadow-xl space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-400/90">
                    {isSedeFilial ? 'Sede / Matriz' : 'Minha Congregação'} • {selectedMonth}
                  </span>
                  <h2 className="text-lg font-black text-white">
                    {currentFilial.name}
                  </h2>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400 font-medium">Prestação:</span>
                <span className={`px-3.5 py-1 rounded-full text-xs font-black uppercase tracking-wide ${
                  filialPrestacaoDoMes?.governancaDirigente?.cienciaStatus === 'Ciência Concedida' || filialPrestacaoDoMes?.vistoDirigenteLocal
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : filialPrestacaoDoMes?.governancaDirigente?.resultadoConferencia === 'Devolvo para correção' || filialPrestacaoDoMes?.situacao === 'Rejeitada / Devolvida'
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                    : filialPrestacaoDoMes?.situacao === 'Homologada pela Sede'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : filialPrestacaoDoMes?.situacao === 'Enviada'
                    ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                    : 'bg-amber-500/20 text-amber-300 border border-amber-500/40 animate-pulse'
                }`}>
                  {filialPrestacaoDoMes?.governancaDirigente?.cienciaStatus === 'Ciência Concedida' || filialPrestacaoDoMes?.vistoDirigenteLocal
                    ? 'CIÊNCIA CONCEDIDA'
                    : filialPrestacaoDoMes?.governancaDirigente?.resultadoConferencia === 'Devolvo para correção' || filialPrestacaoDoMes?.situacao === 'Rejeitada / Devolvida'
                    ? 'DEVOLVIDA PARA CORREÇÃO'
                    : filialPrestacaoDoMes?.situacao === 'Homologada pela Sede'
                    ? 'HOMOLOGADA PELA SEDE'
                    : filialPrestacaoDoMes?.situacao === 'Enviada'
                    ? 'ENVIADA À SEDE'
                    : 'AGUARDANDO CIÊNCIA'}
                </span>
              </div>
            </div>

            {/* Grid de Métricas de Transparência SSOT */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {/* Entradas */}
              <div 
                onClick={() => {
                  setExtratoTipoFiltro('ENTRADA');
                  setExtratoPage(1);
                  setActiveModal('EXTRATO');
                }}
                className="p-3.5 rounded-2xl bg-slate-800/60 hover:bg-slate-800/90 border border-slate-700/60 transition cursor-pointer flex flex-col justify-between"
              >
                <span className="text-[11px] font-bold text-emerald-400 flex items-center gap-1">
                  <DollarSign className="w-3.5 h-3.5" /> Entradas
                </span>
                <div className="mt-2">
                  <div className="text-base sm:text-lg font-black text-white">{formatCurrency(totalReceitas)}</div>
                  <span className="text-[10px] text-slate-400">{filialReceitas.length} reg.</span>
                </div>
              </div>

              {/* Despesas */}
              <div 
                onClick={() => {
                  setExtratoTipoFiltro('SAIDA');
                  setExtratoPage(1);
                  setActiveModal('EXTRATO');
                }}
                className="p-3.5 rounded-2xl bg-slate-800/60 hover:bg-slate-800/90 border border-slate-700/60 transition cursor-pointer flex flex-col justify-between"
              >
                <span className="text-[11px] font-bold text-rose-400 flex items-center gap-1">
                  <Receipt className="w-3.5 h-3.5" /> Despesas
                </span>
                <div className="mt-2">
                  <div className="text-base sm:text-lg font-black text-white">{formatCurrency(totalDespesas)}</div>
                  <span className="text-[10px] text-slate-400">{filialDespesas.length} reg.</span>
                </div>
              </div>

              {/* Saldo Disponível */}
              <div className="p-3.5 rounded-2xl bg-slate-800/60 border border-slate-700/60 flex flex-col justify-between">
                <span className="text-[11px] font-bold text-indigo-400 flex items-center gap-1">
                  <Wallet className="w-3.5 h-3.5" /> Saldo Disponível
                </span>
                <div className="mt-2">
                  <div className={`text-base sm:text-lg font-black ${balancoSegregado.totalSaldo >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {formatCurrency(balancoSegregado.totalSaldo)}
                  </div>
                  <span className="text-[10px] text-slate-400">
                    {custodiaInicialTransportada.tipoOrigem === 'POSICAO_FINANCEIRA_INICIAL_CERTIFICADA'
                      ? `Certificado: ${formatCurrency(custodiaInicialTransportada.total)}`
                      : saldoInicialTransportado > 0
                      ? `Transp. ${formatCurrency(saldoInicialTransportado)}`
                      : 'Operacional'}
                  </span>
                </div>
              </div>

              {/* Comprovantes */}
              <div 
                onClick={() => setActiveModal('COMPROVANTES')}
                className="p-3.5 rounded-2xl bg-slate-800/60 hover:bg-slate-800/90 border border-slate-700/60 transition cursor-pointer flex flex-col justify-between"
              >
                <span className="text-[11px] font-bold text-amber-400 flex items-center gap-1">
                  <FileCheck className="w-3.5 h-3.5" /> Comprovantes
                </span>
                <div className="mt-2">
                  <div className="text-base sm:text-lg font-black text-white">
                    {filialDespesas.length - pendencias.despesasAusentes.length} / {filialDespesas.length}
                  </div>
                  <span className="text-[10px] text-slate-400">
                    {pendencias.despesasAusentes.length === 0 ? '100% regulares' : `${pendencias.despesasAusentes.length} ausente(s)`}
                  </span>
                </div>
              </div>

              {/* Pendências */}
              <div 
                onClick={() => setActiveModal('PRESTACAO')}
                className="p-3.5 rounded-2xl bg-slate-800/60 hover:bg-slate-800/90 border border-slate-700/60 transition cursor-pointer flex flex-col justify-between col-span-2 sm:col-span-1"
              >
                <span className="text-[11px] font-bold text-sky-400 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" /> Pendências
                </span>
                <div className="mt-2">
                  <div className={`text-base sm:text-lg font-black ${pendencias.totalCriticas > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                    {pendencias.totalCriticas}
                  </div>
                  <span className="text-[10px] text-slate-400">
                    {pendencias.totalCriticas > 0 ? 'Requer atenção' : 'Tudo regular'}
                  </span>
                </div>
              </div>
            </div>

            {/* BOTÕES DE AÇÃO DIRETA DA GOVERNANÇA PASTORAL */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => setActiveModal('PRESTACAO')}
                className="w-full py-3 px-4 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-black text-xs sm:text-sm rounded-2xl shadow-lg hover:shadow-amber-500/20 transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5 text-slate-950" />
                <span>CONFERIR PRESTAÇÃO</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setExtratoTipoFiltro('TODOS');
                  setExtratoPage(1);
                  setActiveModal('EXTRATO');
                }}
                className="w-full py-3 px-4 bg-slate-800 hover:bg-slate-700 border border-slate-700 hover:border-slate-600 text-white font-black text-xs sm:text-sm rounded-2xl shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-400" />
                <span>EXTRATO ANALÍTICO</span>
              </button>
            </div>
          </section>

          {/* 2. 🔮 TENDÊNCIAS DA MINHA CONGREGAÇÃO (HML-C-007 - APOIO À DECISÃO) */}
          <section>
            <TendenciasDirigenteCard
              projecao={projecaoIA}
              loading={loadingProjecaoIA}
              onOpenDetalhes={() => setModalTendenciasOpen(true)}
            />
          </section>

          {/* 3. JORNADA DE CONFERÊNCIA & GOVERNANÇA: 4 PILARES INSTITUCIONAIS */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Bloco 1: Conferir Prestação de Contas */}
            <div 
              onClick={() => setActiveModal('PRESTACAO')}
              className="p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-xs hover:border-indigo-400 dark:hover:border-indigo-600 transition cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400">
                    <BarChart3 className="w-6 h-6" />
                  </div>
                  <span className="text-[11px] font-bold text-slate-400">Mensal</span>
                </div>
                <h3 className="text-base font-black text-slate-900 dark:text-white mt-3">
                  Conferir Prestação de Contas
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Examine o balanço de entradas, despesas, repasse institucional e a documentação financeira e comprobatória para ciência e homologação.
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-bold text-indigo-600 dark:text-indigo-400">
                <span>Abrir Conferência da Prestação &rarr;</span>
                <ChevronRight className="w-4 h-4" />
              </div>
            </div>

            {/* Bloco 2: Extrato Analítico Completo (R04-A) */}
            <div 
              onClick={() => {
                setExtratoTipoFiltro('TODOS');
                setExtratoPage(1);
                setActiveModal('EXTRATO');
              }}
              className="p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-xs hover:border-emerald-400 dark:hover:border-emerald-600 transition cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
                    <Receipt className="w-6 h-6" />
                  </div>
                  <span className="text-[11px] font-bold text-slate-400">Transparência SSOT</span>
                </div>
                <h3 className="text-base font-black text-slate-900 dark:text-white mt-3">
                  Extrato Financeiro Analítico
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Consulte item a item todas as movimentações: dízimos por membro, ofertas de cultos, fornecedores e comprovantes.
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-bold text-emerald-600 dark:text-emerald-400">
                <span>Visualizar Extrato Analítico &rarr;</span>
                <ChevronRight className="w-4 h-4" />
              </div>
            </div>

            {/* Bloco 3: Cuidar da Igreja (Patrimônio - R04-E) */}
            <div 
              onClick={() => setActiveModal('PATRIMONIO')}
              className="p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-xs hover:border-amber-400 dark:hover:border-amber-600 transition cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
                    <Package className="w-6 h-6" />
                  </div>
                  <span className="text-[11px] font-bold text-slate-400">Inventário</span>
                </div>
                <h3 className="text-base font-black text-slate-900 dark:text-white mt-3">
                  Patrimônio & Bens da Igreja
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Vistorie o inventário de instrumentos, som, mobiliário e equipamentos com fotos e estado de conservação.
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-bold text-amber-600 dark:text-amber-400">
                <span>Vistoriar Patrimônio &rarr;</span>
                <ChevronRight className="w-4 h-4" />
              </div>
            </div>

            {/* Bloco 4: Compromissos & Contas a Pagar */}
            <div 
              onClick={() => setActiveModal('CONTAS_PAGAR')}
              className="p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-xs hover:border-purple-400 dark:hover:border-purple-600 transition cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="p-3 rounded-2xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400">
                    <Calendar className="w-6 h-6" />
                  </div>
                  <span className="text-[11px] font-bold text-slate-400">Agendamentos</span>
                </div>
                <h3 className="text-base font-black text-slate-900 dark:text-white mt-3">
                  {isSedeFilial ? 'Contas & Compromissos da Sede' : 'Contas & Compromissos da Congregação'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Acompanhe os pagamentos fixos, vencimentos de energia, água e contratos programados pela Tesouraria.
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-bold text-purple-600 dark:text-purple-400">
                <span>Consultar Contas a Pagar &rarr;</span>
                <ChevronRight className="w-4 h-4" />
              </div>
            </div>
          </section>

          {/* 3. ATALHO DE APOIO: SUPORTE COM A SEDE */}
          <section>
            <div 
              onClick={() => setActiveModal('AJUDA')}
              className="p-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-xs hover:border-indigo-400 dark:hover:border-indigo-600 transition cursor-pointer flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400">
                  <HelpCircle className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-black text-slate-900 dark:text-white">Preciso de Ajuda / Suporte da Sede</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Comunicação e alinhamento direto com a Mesa Diretora e Tesouraria Geral</p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </div>
          </section>
        </div>
      ) : (
        /* ------------------------------------------------------------------------- */
        /* CAMADA OPERACIONAL: FAZER → REGISTRAR → CONFERIR → FECHAR → ENVIAR        */
        /* ------------------------------------------------------------------------- */
        <div className="space-y-6">

      {/* ========================================================================= */}
      {/* 1. 🔔 CENTRAL DE PENDÊNCIAS: "O QUE PRECISO FAZER HOJE?" (TF-UX-005)     */}
      {/* ========================================================================= */}
      <section className="bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-900 border border-indigo-900/50 rounded-3xl p-5 sm:p-6 text-white shadow-xl relative overflow-hidden">
        <div className="relative z-10 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className={`p-2 rounded-2xl flex items-center justify-center ${
                pendencias.totalCriticas > 0 
                  ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' 
                  : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
              }`}>
                {pendencias.totalCriticas > 0 ? <AlertCircle className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
              </span>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-white tracking-tight flex items-center gap-2">
                  Minha Central de Pendências
                  {pendencias.totalCriticas > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-rose-600 text-white animate-pulse">
                      {pendencias.totalCriticas} {pendencias.totalCriticas === 1 ? 'ação' : 'ações'}
                    </span>
                  )}
                </h2>
                <p className="text-xs text-slate-400">
                  {pendencias.totalCriticas === 0 
                    ? (isSedeFilial ? 'Parabéns! A Sede está com todas as tarefas e comprovantes em dia.' : 'Parabéns! Sua congregação está com todas as tarefas e comprovantes em dia.') 
                    : (isSedeFilial ? 'Atenção aos itens que requerem sua ação para manter a regularidade da Sede:' : 'Atenção aos itens que requerem sua ação para manter a regularidade da congregação:')}
                </p>
              </div>
            </div>
          </div>

          {/* Grid de Cards de Pendências */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
            
            {/* Card 1: Contas a Vencer */}
            <div 
              onClick={() => setActiveModal('CONTAS_PAGAR')}
              className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between ${
                pendencias.contasVencendo.length > 0 
                  ? 'bg-rose-950/40 hover:bg-rose-950/60 border-rose-800/60 text-rose-200' 
                  : 'bg-slate-800/40 hover:bg-slate-800/70 border-slate-700/50 text-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Próximos Pagamentos</span>
                <Clock className={`w-4 h-4 ${pendencias.contasVencendo.length > 0 ? 'text-rose-400' : 'text-slate-500'}`} />
              </div>
              <div className="mt-2">
                <div className="text-lg font-black">
                  {pendencias.contasVencendo.length > 0 
                    ? `${pendencias.contasVencendo.length} conta(s) urgente(s)` 
                    : `${pendencias.contasProximas.length} agendada(s)`}
                </div>
                <span className="text-[10px] text-slate-400 block mt-0.5">
                  {pendencias.contasVencendo.length > 0 ? 'Vencidas ou vencendo hoje' : 'Nenhuma conta atrasada'}
                </span>
              </div>
              <div className="mt-3 pt-2 border-t border-slate-700/40 flex items-center justify-between text-xs font-bold text-indigo-300">
                <span>Ver contas</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </div>

            {/* Card 2: Comprovantes Ausentes */}
            <div 
              onClick={() => {
                setComprovanteFiltro('AUSENTES');
                setActiveModal('COMPROVANTES');
              }}
              className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between ${
                pendencias.despesasAusentes.length > 0 
                  ? 'bg-amber-950/40 hover:bg-amber-950/60 border-amber-800/60 text-amber-200' 
                  : 'bg-slate-800/40 hover:bg-slate-800/70 border-slate-700/50 text-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Comprovantes</span>
                <Paperclip className={`w-4 h-4 ${pendencias.despesasAusentes.length > 0 ? 'text-amber-400' : 'text-emerald-400'}`} />
              </div>
              <div className="mt-2">
                <div className="text-lg font-black">
                  {pendencias.despesasAusentes.length > 0 
                    ? `${pendencias.despesasAusentes.length} ausente(s)` 
                    : '100% Regularizado'}
                </div>
                <span className="text-[10px] text-slate-400 block mt-0.5">
                  {pendencias.despesasAusentes.length > 0 ? 'Bloqueia envio da prestação' : 'Todos anexados ou em envelope'}
                </span>
              </div>
              <div className="mt-3 pt-2 border-t border-slate-700/40 flex items-center justify-between text-xs font-bold text-amber-300">
                <span>{pendencias.despesasAusentes.length > 0 ? 'Regularizar' : 'Ver relação'}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </div>

            {/* Card 3: Envelopes Físicos */}
            <div 
              onClick={() => setActiveModal('COMPROVANTES')}
              className="p-3.5 rounded-2xl bg-slate-800/40 hover:bg-slate-800/70 border border-slate-700/50 text-slate-300 transition-all cursor-pointer flex flex-col justify-between"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Envelopes Físicos</span>
                <FileCheck className="w-4 h-4 text-amber-400" />
              </div>
              <div className="mt-2">
                <div className="text-lg font-black">
                  {pendencias.comprovantesFisicos.length} documento(s)
                </div>
                <span className="text-[10px] text-slate-400 block mt-0.5">
                  {isSedeFilial 
                    ? 'Arquivar na pasta mensal da Tesouraria Geral / Arquivo Central'
                    : 'Entregar na Sede no malote mensal'}
                </span>
              </div>
              <div className="mt-3 pt-2 border-t border-slate-700/40 flex items-center justify-between text-xs font-bold text-indigo-300">
                <span>Ver lista</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </div>

            {/* Card 4: Status da Prestação Mensal / Fechamento Mensal Financeiro da Sede */}
            {isSedeFilial ? (
              <div 
                onClick={() => setActiveModal('FECHAMENTO_SEDE')}
                className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between ${
                  fechamentoVigente?.statusFechamento === 'FECHADO'
                    ? 'bg-indigo-950/40 hover:bg-indigo-950/60 border-indigo-700/60 text-indigo-200'
                    : 'bg-slate-800/40 hover:bg-slate-800/70 border-slate-700/50 text-slate-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">Fechamento Financeiro {selectedMonth}</span>
                  <Landmark className="w-4 h-4 text-indigo-400" />
                </div>
                <div className="mt-2">
                  <div className="text-sm font-black text-white leading-tight">
                    {fechamentoVigente ? getDescricaoStatusGovernancaSede(fechamentoVigente) : 'Em Elaboração'}
                  </div>
                  <span className="text-[10px] text-slate-300 block mt-1">
                    Saldo Final: {formatCurrency(balancoSegregado.totalSaldo)} (Caixa: {formatCurrency(balancoSegregado.caixaSaldo)} | Bancos: {formatCurrency(balancoSegregado.bancoSaldo)})
                  </span>
                </div>
                <div className="mt-3 pt-2 border-t border-slate-700/40 flex items-center justify-between text-xs font-bold text-indigo-300">
                  <span>{fechamentoVigente?.statusFechamento === 'FECHADO' ? 'Visualizar Fechamento' : 'Executar Fechamento'}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </div>
              </div>
            ) : (
              <div 
                onClick={() => setActiveModal('PRESTACAO')}
                className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between ${
                  pendencias.prestacaoProntaParaEnvio 
                    ? 'bg-emerald-950/40 hover:bg-emerald-950/60 border-emerald-800/60 text-emerald-200' 
                    : 'bg-slate-800/40 hover:bg-slate-800/70 border-slate-700/50 text-slate-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Prestação {selectedMonth}</span>
                  <BarChart3 className={`w-4 h-4 ${pendencias.prestacaoProntaParaEnvio ? 'text-emerald-400' : 'text-slate-400'}`} />
                </div>
                <div className="mt-2">
                  <div className="text-base font-black">
                    {filialPrestacaoDoMes ? filialPrestacaoDoMes.situacao : (pendencias.prestacaoProntaParaEnvio ? 'Pronta para Envio' : 'Em Elaboração')}
                  </div>
                  <span className="text-[10px] text-slate-400 block mt-0.5">
                    {filialPrestacaoDoMes?.situacao === 'Homologada pela Sede' ? 'Aprovada e Homologada' : 
                     pendencias.despesasAusentes.length > 0 ? 'Aguardando comprovantes' : 'Apta para submissão'}
                  </span>
                </div>
                <div className="mt-3 pt-2 border-t border-slate-700/40 flex items-center justify-between text-xs font-bold text-emerald-300">
                  <span>{filialPrestacaoDoMes ? 'Ver detalhes' : 'Enviar agora'}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </div>
              </div>
            )}

          </div>

          {/* 🔮 ALERTA PREDITIVO OPERACIONAL — HML-C-007 (APOIO À DECISÃO) */}
          <AlertaPreditivoTesoureiro
            projecao={projecaoIA}
            loading={loadingProjecaoIA}
            onOpenDetalhes={() => setModalTendenciasOpen(true)}
          />
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 2. AÇÕES PRINCIPAIS: LANÇAR ENTRADA, LANÇAR SAÍDA & FECHAMENTO DE CULTO   */}
      {/* ========================================================================= */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        
        {/* Botão de Lançar Entrada */}
        <button
          type="button"
          onClick={() => setActiveModal('RECEBER')}
          className="group p-5 bg-white dark:bg-slate-900 hover:bg-slate-50/80 dark:hover:bg-slate-800/80 border border-slate-200/80 dark:border-slate-800 hover:border-emerald-500/60 dark:hover:border-emerald-500/60 rounded-3xl shadow-xs hover:shadow-md transition-all text-left flex items-center justify-between cursor-pointer active:scale-[0.99]"
        >
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-13 h-13 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400 group-hover:scale-105 transition-transform shrink-0">
              <DollarSign className="w-7 h-7" />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 block">
                Entradas
              </span>
              <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
                Recebi Dinheiro
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                Dízimos, ofertas, PIX e campanhas
              </p>
            </div>
          </div>
          <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 group-hover:bg-emerald-600 group-hover:text-white transition-all shrink-0 ml-2">
            <Plus className="w-4 h-4" />
          </div>
        </button>

        {/* Botão de Lançar Saída */}
        <button
          type="button"
          onClick={() => setActiveModal('PAGAR')}
          className="group p-5 bg-white dark:bg-slate-900 hover:bg-slate-50/80 dark:hover:bg-slate-800/80 border border-slate-200/80 dark:border-slate-800 hover:border-rose-500/60 dark:hover:border-rose-500/60 rounded-3xl shadow-xs hover:shadow-md transition-all text-left flex items-center justify-between cursor-pointer active:scale-[0.99]"
        >
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-13 h-13 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200/60 dark:border-rose-800/60 flex items-center justify-center text-rose-600 dark:text-rose-400 group-hover:scale-105 transition-transform shrink-0">
              <Receipt className="w-7 h-7" />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400 block">
                Saídas
              </span>
              <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
                Paguei Alguma Coisa
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {isSedeFilial ? 'Registrar pagamento realizado pela Sede' : 'Registrar pagamento realizado pela congregação'}
              </p>
            </div>
          </div>
          <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 group-hover:bg-rose-600 group-hover:text-white transition-all shrink-0 ml-2">
            <Plus className="w-4 h-4" />
          </div>
        </button>

        {/* Botão de Fechamento/Apuração de Culto (HML-2026-061) */}
        <button
          type="button"
          onClick={() => setActiveModal('FECHAMENTO_CULTO')}
          className="group p-5 bg-white dark:bg-slate-900 hover:bg-slate-50/80 dark:hover:bg-slate-800/80 border border-slate-200/80 dark:border-slate-800 hover:border-indigo-500/60 dark:hover:border-indigo-500/60 rounded-3xl shadow-xs hover:shadow-md transition-all text-left flex items-center justify-between cursor-pointer active:scale-[0.99]"
        >
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-13 h-13 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200/60 dark:border-indigo-800/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400 group-hover:scale-105 transition-transform shrink-0">
              <Church className="w-7 h-7" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 block">
                  Arrecadação
                </span>
                {totalFechamentosPendentesValidacao > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[9px] font-black bg-amber-500 text-slate-950">
                    {totalFechamentosPendentesValidacao}
                  </span>
                )}
              </div>
              <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
                Apurar Culto / Envelopes
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                Lançar contagem de dízimos, ofertas e visto
              </p>
            </div>
          </div>
          <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 group-hover:bg-indigo-600 group-hover:text-white transition-all shrink-0 ml-2">
            <CheckCircle2 className="w-4 h-4" />
          </div>
        </button>

      </section>

      {/* ========================================================================= */}
      {/* 2.5 CHECKLIST DE FECHAMENTO DO DIA (HML-2026-053)                         */}
      {/* ========================================================================= */}
      <section>
        <ChecklistFechamentoDia
          currentFilial={currentFilial}
          currentUser={currentUser}
          receitas={receitas}
          despesas={despesas}
          transferenciasEmergenciais={transferenciasEmergenciais}
          fechamentosCulto={fechamentosCulto}
          saldoCaixaFisico={balancoSegregado.caixaSaldo}
          onAbrirFechamentoCulto={() => setActiveModal('FECHAMENTO_CULTO')}
          onAbrirDespesas={() => { setExtratoTipoFiltro('SAIDA'); setActiveModal('EXTRATO'); }}
          onAbrirContasPagar={() => setActiveModal('CONTAS_PAGAR')}
        />
      </section>

      {/* ========================================================================= */}
      {/* 2.6 MOVIMENTAÇÕES DO DIA / LANÇAMENTOS DE HOJE (E-002 / HML-2026-065)    */}
      {/* ========================================================================= */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200/60 dark:border-indigo-800/40 flex items-center justify-center shrink-0 text-indigo-600 dark:text-indigo-400">
              <History className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">
                  Movimentações do Dia (Hoje)
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  {new Date().toLocaleDateString('pt-BR')}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Confirmação imediata de todas as entradas e despesas lançadas nesta data
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => { setExtratoTipoFiltro('TODOS'); setActiveModal('EXTRATO'); }}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Ver Extrato Completo</span>
            </button>
          </div>
        </div>

        {/* Resumo Rápido de Hoje */}
        {(() => {
          const entradasHoje = movimentacoesDeHoje.filter(m => m.tipo === 'ENTRADA');
          const saidasHoje = movimentacoesDeHoje.filter(m => m.tipo === 'SAIDA');
          const totalEntradasHoje = entradasHoje.reduce((sum, m) => sum + m.valor, 0);
          const totalSaidasHoje = saidasHoje.reduce((sum, m) => sum + m.valor, 0);
          const saldoHoje = totalEntradasHoje - totalSaidasHoje;

          return (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="p-3 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-800/40 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400 block">Entradas Hoje ({entradasHoje.length})</span>
                    <span className="text-sm font-black text-emerald-700 dark:text-emerald-300">{formatCurrency(totalEntradasHoje)}</span>
                  </div>
                  <ArrowDownLeft className="w-4 h-4 text-emerald-600 shrink-0" />
                </div>

                <div className="p-3 rounded-2xl bg-rose-50/50 dark:bg-rose-950/30 border border-rose-200/60 dark:border-rose-800/40 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-rose-700 dark:text-rose-400 block">Saídas Hoje ({saidasHoje.length})</span>
                    <span className="text-sm font-black text-rose-700 dark:text-rose-300">{formatCurrency(totalSaidasHoje)}</span>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-rose-600 shrink-0" />
                </div>

                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block">Saldo Movimentado</span>
                    <span className={`text-sm font-black ${saldoHoje >= 0 ? 'text-indigo-700 dark:text-indigo-300' : 'text-rose-600'}`}>
                      {formatCurrency(saldoHoje)}
                    </span>
                  </div>
                  <Wallet className="w-4 h-4 text-slate-400 shrink-0" />
                </div>
              </div>

              {/* Lista de Movimentações de Hoje */}
              {movimentacoesDeHoje.length === 0 ? (
                <div className="p-6 text-center text-slate-400 dark:text-slate-500 bg-slate-50/60 dark:bg-slate-800/30 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700">
                  <Clock className="w-7 h-7 mx-auto mb-1.5 opacity-40 text-slate-400" />
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Nenhum lançamento registrado hoje até o momento.
                  </p>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 block">
                    Ao registrar uma entrada, apurar culto ou lançar uma despesa com data de hoje, ela aparecerá aqui instantaneamente para sua conferência.
                  </span>
                </div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {movimentacoesDeHoje.map((mov) => {
                    const isEntrada = mov.tipo === 'ENTRADA';
                    const isRepasseInterunidade = isSedeFilial && (mov.categoria === 'Entrada Interunidade' || Boolean((mov.rawItem as any)?.competenciaOrigemRepasse));
                    const meioNome = ('meioFinanceiro' in mov.rawItem && mov.rawItem.meioFinanceiro === 'CONTA_BANCARIA') ||
                                     mov.formaPagamento === 'PIX' || mov.formaPagamento === 'Transferência Bancária'
                                     ? (isSedeFilial ? '🏦 Bancário / PIX (Sede)' : '🏦 Conta Bancária') : '💵 Caixa Físico (Cofre)';
                    const competenciaOrigem = (mov.rawItem as any)?.competenciaOrigemRepasse;

                    return (
                      <div
                        key={mov.id}
                        className="p-3 rounded-2xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-3 hover:border-indigo-300 dark:hover:border-indigo-700 transition"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                            isEntrada 
                              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400' 
                              : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400'
                          }`}>
                            {isEntrada ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <h4 className="text-xs font-black text-slate-900 dark:text-white truncate">
                                {mov.descricao}
                              </h4>
                              <span className={`px-2 py-0.2 rounded-full text-[9px] font-black uppercase shrink-0 ${
                                isRepasseInterunidade
                                  ? 'bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300'
                                  : isEntrada
                                  ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                                  : 'bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300'
                              }`}>
                                {isRepasseInterunidade ? 'Entrada Interunidade' : mov.categoria}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate flex items-center gap-2">
                              <span>Forma: <strong>{mov.formaPagamento}</strong></span>
                              <span>•</span>
                              <span>Custódia: <strong className="text-indigo-900 dark:text-indigo-300">{meioNome}</strong></span>
                              {competenciaOrigem && (
                                <>
                                  <span>•</span>
                                  <span>Comp. Originária: <strong className="text-slate-700 dark:text-slate-300">{competenciaOrigem}</strong></span>
                                </>
                              )}
                              {mov.favorecido && (
                                <>
                                  <span>•</span>
                                  <span>{isRepasseInterunidade ? 'Origem:' : isEntrada ? 'Membro:' : 'Fornecedor:'} {mov.favorecido}</span>
                                </>
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="text-right">
                            <span className={`text-xs font-black block ${
                              isEntrada ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                            }`}>
                              {isEntrada ? '+' : '-'}{formatCurrency(mov.valor)}
                            </span>
                            {!isEntrada && (
                              <button
                                type="button"
                                onClick={() => setActiveModal('COMPROVANTES')}
                                className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full uppercase inline-block cursor-pointer transition hover:opacity-80 ${
                                  mov.comprovanteEstado === 'VALIDADO' ? 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300' :
                                  mov.comprovanteEstado === 'DIGITAL' ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300' :
                                  mov.comprovanteEstado === 'FISICO' ? 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300' :
                                  'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                                }`}
                                title="Clique para gerenciar comprovantes desta saída"
                              >
                                {mov.comprovanteEstado === 'VALIDADO' ? '✔ Validado' : mov.comprovanteEstado === 'DIGITAL' ? '🟢 Digital' : mov.comprovanteEstado === 'FISICO' ? '🟡 Físico' : '🔴 Ausente'}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}
      </section>

      {/* ========================================================================= */}
      {/* 3. PAINEL INTEGRADO: MINHA POSIÇÃO FINANCEIRA + O QUE VOU PAGAR?          */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Coluna Principal (7 colunas): MINHA POSIÇÃO FINANCEIRA SEGREGADA */}
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs flex flex-col justify-between">
          <div>
            {/* Cabeçalho Limpo e Equilibrado */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/60 dark:border-emerald-800/40 flex items-center justify-center shrink-0">
                  <Wallet className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white uppercase tracking-wider">
                      Minha Posição Financeira
                    </h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {selectedMonth}
                    </span>
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-medium block mt-0.5">
                    Balanço operacional segregado em tempo real
                  </span>
                </div>
              </div>
              <span className="self-start sm:self-center text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60">
                Segregação SSOT
              </span>
            </div>

            {/* Barra de Ações Operacionais Segregadas (Movimentações e Transferências) */}
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setActiveModal('TRANSFERENCIA_CUSTODIA')}
                className="px-4 py-2.5 text-xs font-bold rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60 flex items-center justify-center gap-2 shadow-2xs transition cursor-pointer active:scale-98"
                title="Movimentar valor entre Caixa Físico e Banco (Depósito ou Suprimento)"
              >
                <ArrowRightLeft className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>Depositar / Suprir Caixa</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveModal('TRANSFERENCIA_EMERGENCIAL')}
                className={`px-4 py-2.5 text-xs font-bold rounded-2xl flex items-center justify-center gap-2 shadow-2xs transition cursor-pointer active:scale-98 relative ${
                  totalEmergenciasPendentes > 0
                    ? 'bg-amber-100 dark:bg-amber-950/80 hover:bg-amber-200/80 text-amber-950 dark:text-amber-200 border-2 border-amber-500/80 ring-2 ring-amber-400/20'
                    : 'bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/60'
                }`}
                title="Transferência extraordinária ou emergencial de recursos da congregação para a Igreja Sede (mediante solicitação da Presidência)"
              >
                <Building2 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>Transferência à Sede</span>
                {totalEmergenciasPendentes > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-600 text-white shadow-xs animate-pulse">
                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                    <span>{totalEmergenciasPendentes} {totalEmergenciasPendentes === 1 ? 'pendente' : 'pendentes'}</span>
                  </span>
                )}
              </button>
            </div>

            {/* Balão / Banner Notificador de Solicitação de Transferência da Sede */}
            {totalEmergenciasPendentes > 0 && (
              <motion.div 
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-4 p-3.5 sm:p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-400/80 dark:border-amber-600/60 text-amber-950 dark:text-amber-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
              >
                <div className="flex items-start sm:items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <AlertTriangle className="w-5 h-5 animate-pulse" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-black uppercase tracking-wide text-amber-900 dark:text-amber-200">
                        {isSedeUser 
                          ? `${totalEmergenciasPendentes} Transferência(s) Aguardando Homologação da Sede`
                          : totalEmergenciasPendentes === 1 
                            ? 'Solicitação de Transferência da Sede Pendente' 
                            : `${totalEmergenciasPendentes} Solicitações de Transferência da Sede`}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-rose-600 text-white shadow-2xs uppercase">
                        Ação Obrigatória
                      </span>
                    </div>
                    <p className="text-xs text-amber-800 dark:text-amber-300 font-medium mt-0.5">
                      {isSedeUser 
                        ? 'Existem transferências executadas pelas congregações aguardando conferência e confirmação de recebimento na Sede.'
                        : 'A Presidência / Mesa Diretora da Sede emitiu ordem extraordinária para cumprimento financeiro desta congregação.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal('TRANSFERENCIA_EMERGENCIAL')}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 active:scale-95 text-white font-bold text-xs shrink-0 flex items-center justify-center gap-1.5 shadow-xs transition cursor-pointer"
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>{isSedeUser ? 'Conferir na Sede' : 'Visualizar e Cumprir'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            )}

            {/* SEGREGATED CARDS: CAIXA FÍSICO VS BANCÁRIO / PIX EM 2 COLUNAS */}
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              
              {/* Bloco 1: 💵 CAIXA FÍSICO (Espécie / Cofre da Unidade) */}
              <div className="p-4 rounded-2xl bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-800/40 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-2 border-b border-emerald-100/70 dark:border-emerald-900/40">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-lg bg-emerald-100 dark:bg-emerald-900/50 flex items-center justify-center">
                        <DollarSign className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      </div>
                      <span className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wide">
                        Caixa Físico (Espécie)
                      </span>
                    </div>
                    <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100/90 dark:bg-emerald-900/60 px-2 py-0.5 rounded-md border border-emerald-200/50 dark:border-emerald-700/40">
                      Cofre Local
                    </span>
                  </div>
                  
                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs bg-white/70 dark:bg-slate-900/50 p-2.5 rounded-xl border border-emerald-100/60 dark:border-emerald-900/30">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block text-[10px] font-medium">Entradas:</span>
                      <strong className="text-emerald-600 dark:text-emerald-400 font-extrabold text-xs">{formatCurrency(balancoSegregado.caixaEntradas)}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block text-[10px] font-medium">Saídas:</span>
                      <strong className="text-rose-600 dark:text-rose-400 font-extrabold text-xs">{formatCurrency(balancoSegregado.caixaSaidas)}</strong>
                    </div>
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-emerald-200/60 dark:border-emerald-800/40 flex items-center justify-between">
                  <div className="flex flex-col">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Saldo no Cofre:</span>
                    {custodiaInicialTransportada.caixa > 0 && (
                      <span className="text-[10px] text-emerald-700 dark:text-emerald-300 font-medium">
                        {custodiaInicialTransportada.tipoOrigem === 'POSICAO_FINANCEIRA_INICIAL_CERTIFICADA' ? 'Certificado' : 'Transp'}: {formatCurrency(custodiaInicialTransportada.caixa)}
                      </span>
                    )}
                  </div>
                  <span className={`text-base font-black ${balancoSegregado.caixaSaldo >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                    {formatCurrency(balancoSegregado.caixaSaldo)}
                  </span>
                </div>
              </div>

              {/* Bloco 2: 🏦 BANCO / PIX */}
              <div className="p-4 rounded-2xl bg-indigo-50/40 dark:bg-indigo-950/20 border border-indigo-200/70 dark:border-indigo-800/40 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-2 border-b border-indigo-100/70 dark:border-indigo-900/40">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-lg bg-indigo-100 dark:bg-indigo-900/50 flex items-center justify-center">
                        <Landmark className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      </div>
                      <span className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wide">
                        Banco / PIX
                      </span>
                    </div>
                    {balancoSegregado.statusConta === 'PROPRIA' ? (
                      <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100/90 dark:bg-emerald-900/60 px-2 py-0.5 rounded-md border border-emerald-200/50 dark:border-emerald-700/40 whitespace-nowrap">
                        Conta Própria
                      </span>
                    ) : balancoSegregado.statusConta === 'COMPARTILHADA_SEDE' ? (
                      <span className="text-[10px] font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-100/90 dark:bg-indigo-900/60 px-2 py-0.5 rounded-md border border-indigo-200/50 dark:border-indigo-700/40 whitespace-nowrap">
                        Banco Local
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold text-slate-600 dark:text-slate-400 bg-slate-200/90 dark:bg-slate-800 px-2 py-0.5 rounded-md border border-slate-300/50 dark:border-slate-700/40 whitespace-nowrap">
                        Banco Local
                      </span>
                    )}
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs bg-white/70 dark:bg-slate-900/50 p-2.5 rounded-xl border border-indigo-100/60 dark:border-indigo-900/30">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block text-[10px] font-medium">Entradas:</span>
                      <strong className="text-indigo-600 dark:text-indigo-400 font-extrabold text-xs">{formatCurrency(balancoSegregado.bancoEntradas)}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block text-[10px] font-medium">Saídas:</span>
                      <strong className="text-rose-600 dark:text-rose-400 font-extrabold text-xs">{formatCurrency(balancoSegregado.bancoSaidas)}</strong>
                    </div>
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-indigo-200/60 dark:border-indigo-800/40 flex items-center justify-between">
                  <div className="flex flex-col">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Saldo Bancário:
                    </span>
                    {custodiaInicialTransportada.banco > 0 && (
                      <span className="text-[10px] text-indigo-700 dark:text-indigo-300 font-medium">
                        {custodiaInicialTransportada.tipoOrigem === 'POSICAO_FINANCEIRA_INICIAL_CERTIFICADA' ? 'Certificado' : 'Transp'}: {formatCurrency(custodiaInicialTransportada.banco)}
                      </span>
                    )}
                  </div>
                  <span className={`text-base font-black ${balancoSegregado.bancoSaldo >= 0 ? 'text-indigo-600 dark:text-indigo-400' : 'text-rose-600 dark:text-rose-400'}`}>
                    {formatCurrency(balancoSegregado.bancoSaldo)}
                  </span>
                </div>
              </div>

            </div>

            {/* Bloco 3: 📊 SALDO TOTAL CONSOLIDADO E TRANSPORTE M → M+1 */}
            <div className="mt-4 p-4 bg-slate-50/90 dark:bg-slate-800/60 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-xs space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-slate-700/70">
                <div className="space-y-0.5">
                  <span className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider block">
                    {isSedeFilial ? 'Saldo Total da Sede' : 'Saldo Total Consolidado da Congregação'}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium block">
                    Caixa Físico ({formatCurrency(balancoSegregado.caixaSaldo)}) + Bancário ({formatCurrency(balancoSegregado.bancoSaldo)})
                    {balancoSegregado.pendenciasConciliacaoCustodia > 0 && (
                      <span className="text-amber-600 dark:text-amber-400 font-bold ml-1">
                        + Pendente de Classificação ({formatCurrency(balancoSegregado.pendenciasConciliacaoCustodia)})
                      </span>
                    )}
                  </span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Saldo Disponível:</span>
                  <div className={`text-xl sm:text-2xl font-black ${balancoSegregado.totalSaldo >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                    {formatCurrency(balancoSegregado.totalSaldo)}
                  </div>
                </div>
              </div>

              {isHomologadaSede && totalDespesasNaoEfetivadas > 0 && (
                <div className="mt-3 p-3 bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-300 rounded-xl text-xs">
                  <strong>Despesas sem desembolso efetivado:</strong> {formatCurrency(totalDespesasNaoEfetivadas)} em rascunhos, pendências ou aprovadas sem efetivação não entram nas saídas de caixa/banco. Aprovação não comprova pagamento. O fechamento homologado permanece preservado; regularize cada lançamento somente após conferir comprovante e evidência de pagamento.
                </div>
              )}

              {/* Banner Informativo quando houver receitas pendentes de conciliação física/bancária (CRED-084-R47) */}
              {balancoSegregado.pendenciasConciliacaoCustodia > 0 && (
                <div className="p-3 bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300 rounded-xl text-xs flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
                    <span>
                      <strong>Custódia em Conciliação:</strong> {formatCurrency(balancoSegregado.pendenciasConciliacaoCustodia)} em receitas mistas aguardam decomposição entre Caixa e Banco. O valor está incluído no saldo total registrado, mas aguarda conciliação e classificação entre caixa físico e banco.
                    </span>
                  </div>
                  <span className="text-[10px] uppercase font-black px-2 py-0.5 rounded-md bg-amber-200/60 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 shrink-0">
                    SSOT Preservado
                  </span>
                </div>
              )}

              {/* Separação Conceitual Canônica: Saldo Transportado vs Operacional do Mês (HML-SED-018-FIX) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1 text-xs">
                <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/60">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">
                    {custodiaInicialTransportada.tipoOrigem === 'POSICAO_FINANCEIRA_INICIAL_CERTIFICADA'
                      ? 'Posição Inicial Certificada (SSOT)'
                      : 'Saldo Inicial Transportado'}
                  </span>
                  <strong className="text-sm font-black text-slate-800 dark:text-slate-200 mt-0.5 block">
                    {isHydratingAberturas && custodiaInicialTransportada.tipoOrigem === 'SALDO_PADRAO' ? (
                      <span className="text-xs text-amber-600 dark:text-amber-400 font-bold animate-pulse">Sincronizando saldo inicial...</span>
                    ) : custodiaInicialTransportada.tipoOrigem === 'POSICAO_FINANCEIRA_INICIAL_CERTIFICADA' ? (
                      formatCurrency(custodiaInicialTransportada.total)
                    ) : (
                      formatCurrency(saldoInicialTransportado)
                    )}
                  </strong>
                  <span className="text-[9px] text-slate-500 dark:text-slate-400 font-medium block mt-0.5">
                    {isHydratingAberturas && custodiaInicialTransportada.tipoOrigem === 'SALDO_PADRAO' ? (
                      'Carregando dados oficiais da unidade'
                    ) : custodiaInicialTransportada.tipoOrigem === 'POSICAO_FINANCEIRA_INICIAL_CERTIFICADA' ? (
                      `Posição certificada oficial (${custodiaInicialTransportada.origemCompetencia})`
                    ) : custodiaInicialTransportada.origemCompetencia ? (
                      `Origem: ${custodiaInicialTransportada.origemCompetencia} ${custodiaInicialTransportada.versaoFechamento ? `(v${custodiaInicialTransportada.versaoFechamento})` : ''}`
                    ) : (
                      'Competência anterior'
                    )}
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/60">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">
                    {isSedeFilial ? 'Entradas no Período (Sede)' : 'Entradas da Competência'}
                  </span>
                  <strong className="text-sm font-black text-emerald-600 dark:text-emerald-400 mt-0.5 block">
                    {formatCurrency(totaisCompetenciaExibicao.totalReceitas)}
                  </strong>
                  <span className="text-[9px] text-slate-400 block mt-0.5">
                    {filialReceitas.length} lançamento(s){isHomologadaSede ? ' • fechamento homologado' : ''}
                  </span>
                  {isSedeFilial && totalReceitas > 0 && (
                    <span className="text-[9px] text-indigo-600 dark:text-indigo-400 font-medium block mt-0.5">
                      {filialReceitas.some(r => r.categoria === 'Entrada Interunidade' || Boolean(r.competenciaOrigemRepasse))
                        ? 'Inclui repasses interunidade recebidos'
                        : 'Receitas próprias da Sede'}
                    </span>
                  )}
                </div>

                <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/60">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Despesas efetivadas da competência</span>
                  <strong className="text-sm font-black text-rose-600 dark:text-rose-400 mt-0.5 block">
                    {formatCurrency(totaisCompetenciaExibicao.totalDespesas)}
                  </strong>
                  <span className="text-[9px] text-slate-400 block mt-0.5">
                    {quantidadeDespesasEfetivadas} efetivada(s){isHomologadaSede ? ' • fechamento homologado' : ''}
                  </span>
                  {quantidadeDespesasNaoEfetivadas > 0 && (
                    <span className="text-[9px] text-amber-600 dark:text-amber-400 font-medium block mt-1">
                      {quantidadeDespesasNaoEfetivadas} pendente(s) / sem efetivação: {formatCurrency(totalDespesasNaoEfetivadas)}
                    </span>
                  )}
                </div>

                <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/60">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Fluxo Financeiro Líquido</span>
                  <strong className={`text-sm font-black mt-0.5 block ${
                    totaisCompetenciaExibicao.fluxoLiquido < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}>
                    {formatCurrency(totaisCompetenciaExibicao.fluxoLiquido)}
                  </strong>
                  <span className="text-[9px] text-slate-400 block mt-0.5">
                    Entradas - Saídas
                  </span>
                </div>
              </div>
            </div>

            {/* Bloco 4: REPASSE OU CONSOLIDAÇÃO DE REPASSES (HML-2026-079) */}
            {isSedeUser || currentFilial.isSede ? (
              <div 
                onClick={() => setActiveModal('CONSOLIDACAO_REPASSES')}
                className="mt-4 p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/40 border-2 border-indigo-200/80 dark:border-indigo-800/80 shadow-xs hover:border-indigo-500 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between pb-2.5 border-b border-indigo-200/60 dark:border-indigo-800/60">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4.5 h-4.5 text-indigo-600 dark:text-indigo-400" />
                    <div>
                      <span className="text-xs font-black text-indigo-950 dark:text-indigo-200 uppercase tracking-wide block">
                        Consolidação de Repasses das Congregações
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                        Transferências Institucionais (Custódia Sede) • {selectedMonth}
                      </span>
                    </div>
                  </div>
                  <span className="text-[10px] font-black uppercase px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 shadow-2xs">
                    {estatisticasConsolidacaoRepasses.congsConfirmadas} / {estatisticasConsolidacaoRepasses.totalCongregacoes} Confirmados
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-100 dark:border-slate-800">
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Total Recebido no Mês</span>
                    <strong className="text-sm font-black text-emerald-600 dark:text-emerald-400 block mt-0.5">
                      {formatCurrency(estatisticasConsolidacaoRepasses.totalRecebidoMes)}
                    </strong>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-100 dark:border-slate-800">
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Congregações Recebidas</span>
                    <strong className="text-sm font-black text-indigo-600 dark:text-indigo-400 block mt-0.5">
                      {estatisticasConsolidacaoRepasses.congsConfirmadas} congregações
                    </strong>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-100 dark:border-slate-800">
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Pendentes de Confirmação</span>
                    <strong className="text-sm font-black text-amber-600 dark:text-amber-400 block mt-0.5">
                      {estatisticasConsolidacaoRepasses.congsPendentes} congregações
                    </strong>
                  </div>
                </div>

                <div className="mt-3 pt-2 flex items-center justify-between text-xs font-bold text-indigo-600 dark:text-indigo-400 group-hover:translate-x-0.5 transition-transform">
                  <span>Abrir Painel de Consolidação & Homologação de Repasses &rarr;</span>
                  <ChevronRight className="w-4 h-4" />
                </div>
              </div>
            ) : (
              <div 
                onClick={() => setActiveModal('REPASSE')}
                className="mt-4 p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80 shadow-xs hover:border-indigo-400/60 dark:hover:border-indigo-600/60 transition-all cursor-pointer"
              >
                <div className="flex items-center justify-between pb-2.5 border-b border-slate-200/60 dark:border-slate-700/60">
                  <div className="flex items-center gap-2">
                    <ArrowUpRight className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <span className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wide">
                      Repasse Oficial do Mês (30%)
                    </span>
                    {erroLedgerCreditoRepasse && (
                      <span role="alert" className="ml-2 text-[10px] font-bold text-rose-600 dark:text-rose-400">
                        Ledger de créditos indisponível — repasse não conciliado
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700 shadow-2xs">
                    {movimentacoesCreditoRepasse === null || erroLedgerCreditoRepasse
                      ? 'Bloqueado — ledger não confirmado'
                      : isRepasseLiquidado(repasseCalculo.status) ? '✓ Quitado' :
                        repasseCalculo.status === 'CREDITO_ANTECIPADO' ? '✓ Liquidado' :
                        repasseCalculo.status === 'ISENTO' ? 'Isento' :
                        repasseCalculo.status === 'PARCIALMENTE_PAGO' ? 'Parcial' : 'Pendente'}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">Repasse devido ({repasseCalculo.aliquotaAplicada}%):</span>
                      <strong className="text-slate-800 dark:text-slate-200 font-bold">
                        {movimentacoesCreditoRepasse === null || erroLedgerCreditoRepasse ? '—' : formatCurrency(repasseCalculo.repasseConstituido)}
                      </strong>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">Repasse já compensado:</span>
                      <strong className={repasseCalculo.repasseJaPago > 0 ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-slate-600 dark:text-slate-400 font-medium'}>
                        {movimentacoesCreditoRepasse === null || erroLedgerCreditoRepasse ? '—' : formatCurrency(repasseCalculo.repasseJaPago)}
                      </strong>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">Transf. emergenciais:</span>
                      <strong className={totalTransferenciasEmergenciaisEfetivadas > 0 ? 'text-amber-600 dark:text-amber-400 font-bold' : 'text-slate-600 dark:text-slate-400 font-medium'}>
                        {formatCurrency(totalTransferenciasEmergenciaisEfetivadas)}
                      </strong>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">Saldo a repassar:</span>
                      <strong className={repasseCalculo.repasseAPagar > 0 ? 'text-rose-600 dark:text-rose-400 font-black text-sm' : 'text-emerald-600 dark:text-emerald-400 font-bold text-sm'}>
                        {movimentacoesCreditoRepasse === null || erroLedgerCreditoRepasse ? '—' : formatCurrency(repasseCalculo.repasseAPagar)}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs px-1">
              <span className="text-slate-500 dark:text-slate-400 text-xs font-medium">(-) Contas a Vencer no Mês:</span>
              <span className="font-extrabold text-slate-800 dark:text-slate-200 text-xs">{formatCurrency(totalCompromissosMes)}</span>
            </div>
          </div>

          <div className="mt-5 pt-3.5 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                  {!ledgerCreditoConfirmado ? 'Apuração bloqueada' : repasseCalculo.repasseAPagar > 0 ? 'Repasse Pendente' : 'Disponível Real Líquido'}
                </span>
                <span className="text-[11px] text-slate-400 font-medium">
                  {!ledgerCreditoConfirmado ? 'Ledger de créditos não confirmado' : repasseCalculo.repasseAPagar > 0 ? 'Obrigação Regimental a Quitar' : 'Saldo Livre após Repasse & Contas'}
                </span>
              </div>
              <span className={`text-xl font-black ${repasseCalculo.repasseAPagar > 0 ? 'text-amber-600 dark:text-amber-400' : repasseCalculo.disponivelReal >= 0 ? 'text-indigo-600 dark:text-indigo-400' : 'text-rose-600'}`}>
                {ledgerCreditoConfirmado ? (repasseCalculo.repasseAPagar > 0 ? formatCurrency(repasseCalculo.repasseAPagar) : formatCurrency(repasseCalculo.disponivelReal)) : '—'}
              </span>
            </div>

            {ledgerCreditoConfirmado && repasseCalculo.alertaCaixaComprometido && (
              <div className={`mt-3 p-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${repasseCalculo.repasseAPagar > 0 ? 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300' : 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-300'}`}>
                <AlertTriangle className={`w-4 h-4 shrink-0 ${repasseCalculo.repasseAPagar > 0 ? 'text-amber-600' : 'text-rose-500'}`} />
                {repasseCalculo.repasseAPagar > 0 ? (
                  <span>Atenção: existe repasse institucional pendente da competência {selectedMonth.includes('-') ? `${selectedMonth.split('-')[1]}/${selectedMonth.split('-')[0]}` : selectedMonth}.</span>
                ) : repasseCalculo.repasseAPagar === 0 && totalCompromissosMes === 0 ? (
                  <span>Atenção: Saldo financeiro negativo de {formatCurrency(repasseCalculo.deficitDisponibilidade)}. Não há repasse ou contas a vencer pendentes nesta competência.</span>
                ) : (
                  <span>Atenção: Contas a vencer de {formatCurrency(repasseCalculo.deficitDisponibilidade)} superiores ao saldo em caixa.</span>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Coluna Secundária (5 colunas): O QUE VOU PAGAR? (PRÓXIMOS COMPROMISSOS - C3.3) */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200/60 dark:border-indigo-800/40 flex items-center justify-center shrink-0">
                  <Calendar className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white uppercase tracking-wider">
                    Contas a Vencer
                  </h3>
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-medium block mt-0.5">
                    Próximos compromissos
                  </span>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => setActiveModal('CONTAS_PAGAR')}
                className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                Gerenciar &rarr;
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {filialContasPagar.filter(c => c.situacao === 'Pendente').length === 0 ? (
                <div className="p-8 text-center text-slate-400 dark:text-slate-500 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700">
                  <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-300">Nenhum pagamento pendente no momento!</p>
                  <span className="text-xs text-slate-500 dark:text-slate-400 mt-1 block">
                    Todas as contas agendadas {isSedeFilial ? 'da Sede' : 'da sua congregação'} foram quitadas.
                  </span>
                </div>
              ) : (
                filialContasPagar
                  .filter(c => c.situacao === 'Pendente')
                  .slice(0, 4)
                  .map(conta => {
                    const hoje = new Date().toISOString().split('T')[0];
                    const isAtrasado = conta.vencimento < hoje;
                    const isHoje = conta.vencimento === hoje;

                    return (
                      <div 
                        key={conta.id}
                        className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${isAtrasado ? 'bg-rose-500' : isHoje ? 'bg-amber-500' : 'bg-emerald-500'}`} />
                            <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {conta.descricao}
                            </h4>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-2">
                            <span>Vencimento: {new Date(conta.vencimento + 'T00:00:00').toLocaleDateString('pt-BR')}</span>
                            {isAtrasado && <span className="text-rose-600 dark:text-rose-400 font-extrabold">(Vencida)</span>}
                            {isHoje && <span className="text-amber-600 dark:text-amber-400 font-extrabold">(Vence Hoje)</span>}
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-sm font-black text-slate-900 dark:text-white">
                            {formatCurrency(conta.valor)}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setPayingConta(conta);
                              setPayingComprovanteModo('DIGITAL');
                              setPayingFile(null);
                              setActiveModal('CONTAS_PAGAR');
                            }}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
                          >
                            Pagar
                          </button>
                        </div>
                      </div>
                    );
                  })
              )}
            </div>
          </div>

          <div className="mt-5 pt-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
            <span>Compromissos pendentes: <strong className="text-slate-800 dark:text-slate-200">{pendencias.contasVencendo.length + pendencias.contasProximas.length}</strong></span>
            <span>Total a pagar: <strong className="text-slate-800 dark:text-slate-200">{formatCurrency(totalCompromissosMes)}</strong></span>
          </div>
        </section>

      </div>

      {/* ========================================================================= */}
      {/* 4. ATALHOS COMPLEMENTARES: CUIDAR DA IGREJA & PRECISO DE AJUDA            */}
      {/* ========================================================================= */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        
        {/* Cuidar da Igreja (Patrimônio Simplificado - C3.7) */}
        <div 
          onClick={() => setActiveModal('PATRIMONIO')}
          className="p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-xs hover:border-amber-400 dark:hover:border-amber-600 hover:shadow-md transition-all cursor-pointer flex items-center justify-between group"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/60 dark:border-amber-800/40 text-amber-600 dark:text-amber-400 flex items-center justify-center group-hover:scale-105 transition-transform">
              <Package className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-sm font-black text-slate-900 dark:text-white">Cuidar da Igreja (Patrimônio)</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Cadastrar bens, equipamentos e instrumentos</p>
            </div>
          </div>
          <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200 transition-colors">
            <ChevronRight className="w-4 h-4" />
          </div>
        </div>

        {/* Preciso de Ajuda (Falar com a Sede - C3.8) */}
        <div 
          onClick={() => setActiveModal('AJUDA')}
          className="p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-xs hover:border-indigo-400 dark:hover:border-indigo-600 hover:shadow-md transition-all cursor-pointer flex items-center justify-between group"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200/60 dark:border-indigo-800/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center group-hover:scale-105 transition-transform">
              <HelpCircle className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-sm font-black text-slate-900 dark:text-white">Preciso de Ajuda</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Dúvidas de lançamento ou suporte com a Sede</p>
            </div>
          </div>
          <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200 transition-colors">
            <ChevronRight className="w-4 h-4" />
          </div>
        </div>

      </section>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 1: RECEBER DINHEIRO (ENTRADAS ÁGEIS)                                */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {activeModal === 'RECEBER' && (
          <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-lg p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                  <DollarSign className="w-5 h-5" />
                  <h3 className="text-base font-black text-slate-900 dark:text-white">Lançar Entrada no Caixa</h3>
                </div>
                <button onClick={() => setActiveModal(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs font-bold">
                  ✕ Fechar
                </button>
              </div>

              <form onSubmit={handleSaveReceita} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Categoria de Entrada</label>
                  <select
                    value={recCategoria}
                    onChange={(e) => {
                      setRecCategoria(e.target.value);
                      if (e.target.value !== 'Dízimos') {
                        setRecDizimistaId('');
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100"
                  >
                    <option value="Dízimos">Dízimos de Membros</option>
                    <option value="Ofertas">Ofertas de Culto</option>
                    <option value="Oferta Alçada">Oferta Alçada</option>
                    <option value="Campanhas">Campanhas Especiais</option>
                    <option value="Eventos">Eventos / Congressos</option>
                    <option value="Outras Receitas">Outras Entradas</option>
                  </select>
                </div>

                {/* E-009: Destinação / Subcategoria Vinculada para Isenção ou Alocação */}
                {(recCategoria === 'Campanhas' || recCategoria === 'Eventos' || recCategoria === 'Outras Receitas' || recCategoria === 'Oferta Alçada' || recCategoria === 'Ofertas') && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Destinação / Finalidade do Recurso
                    </label>
                    <select
                      value={recSubcategoria}
                      onChange={(e) => setRecSubcategoria(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100"
                    >
                      <option value="Geral">Geral / Livre Aplicação</option>
                      <option value="Jovens">Departamento de Jovens — UMADBRAS (Isento)</option>
                      <option value="Senhoras">Departamento de Senhoras — CIBE (Isento)</option>
                      <option value="Infantil">Departamento Infantil — KIDS (Isento)</option>
                      <option value="Varões">Departamento de Varões — UVADBRAS (Isento)</option>
                      <option value="EBD">Escola Bíblica Dominical — EBD (Isento)</option>
                      <option value="Missões">Departamento de Missões — Missões (Isento)</option>
                      <option value="Construção">Construção / Reforma do Templo (Isento)</option>
                      <option value="Ação Social">Ação Social / Beneficência (Isento)</option>
                    </select>
                  </div>
                )}

                {/* E-009: Sinalização Canônica Visual de Incidência de Repasse à Sede */}
                {(() => {
                  const incideRepasse = isReceitaElegivelRepasse({ categoria: recCategoria as any, subcategoria: recSubcategoria });
                  return incideRepasse ? (
                    <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 text-blue-800 dark:text-blue-300 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0"></span>
                        <strong className="font-bold">🔵 INCIDE NO REPASSE — 30%</strong>
                      </div>
                      <span className="text-[10px] text-blue-600 dark:text-blue-400 font-medium">Base Geral Sede</span>
                    </div>
                  ) : (
                    <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0"></span>
                        <strong className="font-bold">🟢 ISENTO DE REPASSE — 0%</strong>
                      </div>
                      <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">Destinação Vinculada</span>
                    </div>
                  );
                })()}

                {/* C02: Identificação do Dizimista / Contribuinte SSOT */}
                {recCategoria === 'Dízimos' && (
                  <div className="p-3 bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-black text-emerald-800 dark:text-emerald-300">
                        Identificar Dizimista (Membro)
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowNovoDizimistaInline(!showNovoDizimistaInline)}
                        className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        {showNovoDizimistaInline ? '✕ Fechar' : '+ Cadastrar Novo Membro'}
                      </button>
                    </div>

                    {!showNovoDizimistaInline ? (
                      <div>
                        <select
                          value={recDizimistaId}
                          onChange={(e) => setRecDizimistaId(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 text-xs font-bold text-slate-800 dark:text-slate-100"
                        >
                          <option value="">(Não identificado / Contribuinte Anônimo)</option>
                          {filialDizimistas.map(d => (
                            <option key={d.id} value={d.id}>{d.nomeCompleto}</option>
                          ))}
                        </select>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-1">
                          Vínculo canônico oficial para o relatório de fidelidade pastoral.
                        </span>
                      </div>
                    ) : (
                      <div className="space-y-2 pt-1 border-t border-emerald-200 dark:border-emerald-800">
                        <input
                          type="text"
                          placeholder="Nome completo do membro..."
                          value={novoDizimistaNome}
                          onChange={(e) => setNovoDizimistaNome(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-indigo-300 dark:border-indigo-700 text-xs font-bold text-slate-800 dark:text-slate-100"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setShowNovoDizimistaInline(false)}
                            className="px-2.5 py-1 text-[11px] font-medium text-slate-500"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={handleCadastrarNovoDizimistaInline}
                            className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-bold"
                          >
                            Salvar e Vincular
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Valor (R$)</label>
                    <input 
                      type="text"
                      placeholder="0,00"
                      value={recValor}
                      onChange={(e) => setRecValor(e.target.value)}
                      required
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-black text-emerald-600 dark:text-emerald-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Data</label>
                    <input 
                      type="date"
                      value={recData}
                      onChange={(e) => setRecData(e.target.value)}
                      required
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>

                {/* HML-V130-FASE3: Meio Financeiro & Forma de Pagamento */}
                <div className="p-3.5 bg-slate-50 dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Forma de Pagamento</label>
                    <select
                      value={recForma}
                      onChange={(e) => {
                        const novaForma = e.target.value as FormaPagamento;
                        setRecForma(novaForma);
                        // Sugestão inteligente de Meio Financeiro
                        setRecMeio(sugerirMeioFinanceiro(novaForma));
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100"
                    >
                      <option value="Dinheiro">Dinheiro Físico</option>
                      <option value="PIX">PIX</option>
                      <option value="PIX + Dinheiro">PIX + Dinheiro (Misto)</option>
                      <option value="Cartão de Débito">Cartão de Débito (Maquininha)</option>
                      <option value="Cartão de Crédito">Cartão de Crédito</option>
                      <option value="Transferência Bancária">Transferência Bancária / TED</option>
                      <option value="Boleto">Boleto</option>
                    </select>
                  </div>

                  {/* BLOCO CONDICIONAL: RECEITA MISTA (DINHEIRO + PIX) */}
                  {recForma === 'PIX + Dinheiro' ? (
                    <div className="p-3 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 rounded-xl space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                          <Coins className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          Composição da Receita (Dinheiro + PIX)
                        </span>
                        <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-900/60 px-2 py-0.5 rounded-md">
                          Receita Única Segregada
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
                            <span>💵 Dinheiro</span>
                            <span className="text-[10px] font-normal text-slate-500">(Caixa Físico)</span>
                          </label>
                          <input
                            type="text"
                            placeholder="0,00"
                            value={recValorDinheiro}
                            onChange={(e) => setRecValorDinheiro(e.target.value)}
                            required
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 text-xs font-bold text-emerald-700 dark:text-emerald-300"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
                            <span>🏦 PIX</span>
                            <span className="text-[10px] font-normal text-slate-500">(Bancário/Conta)</span>
                          </label>
                          <input
                            type="text"
                            placeholder="0,00"
                            value={recValorPix}
                            onChange={(e) => setRecValorPix(e.target.value)}
                            required
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-indigo-300 dark:border-indigo-700 text-xs font-bold text-indigo-700 dark:text-indigo-300"
                          />
                        </div>
                      </div>

                      {/* Painel de Conferência Matemática em Tempo Real */}
                      {(() => {
                        const totalNum = parseFloat(recValor.replace(',', '.')) || 0;
                        const dinNum = parseFloat(recValorDinheiro.replace(',', '.')) || 0;
                        const pixNum = parseFloat(recValorPix.replace(',', '.')) || 0;
                        const soma = Math.round((dinNum + pixNum) * 100) / 100;
                        const diff = Math.round((soma - totalNum) * 100) / 100;
                        const isValid = totalNum > 0 && Math.abs(diff) === 0 && (dinNum > 0 || pixNum > 0) && dinNum >= 0 && pixNum >= 0;

                        return (
                          <div className="pt-2 border-t border-emerald-200/60 dark:border-emerald-800/40 text-[11px] space-y-1">
                            <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                              <span>Soma das Parcelas:</span>
                              <span className="font-bold">{formatCurrency(soma)}</span>
                            </div>
                            <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                              <span>Valor Total da Entrada:</span>
                              <span className="font-bold">{formatCurrency(totalNum)}</span>
                            </div>
                            <div className="flex items-center justify-between pt-1 font-bold">
                              <span>Status da Conferência:</span>
                              {isValid ? (
                                <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Composição 100% Conferida (OK)
                                </span>
                              ) : (
                                <span className="text-amber-600 dark:text-amber-400 flex items-center gap-1">
                                  <AlertCircle className="w-3.5 h-3.5" />
                                  {diff > 0 
                                    ? `Diferença: +${formatCurrency(Math.abs(diff))} (Excedente)` 
                                    : (diff < 0 
                                        ? `Diferença: -${formatCurrency(Math.abs(diff))} (Faltando)` 
                                        : 'Aguardando preenchimento')}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center justify-between">
                        <span>Onde o dinheiro entrou? (Meio Financeiro)</span>
                        <span className="text-[10px] font-semibold text-slate-400">Segregação de Saldos</span>
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setRecMeio('CAIXA_FISICO')}
                          className={`p-2.5 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-2 ${
                            recMeio === 'CAIXA_FISICO'
                              ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <Coins className="w-4 h-4" />
                          <span>💵 Caixa Físico (Cofre)</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setRecMeio('CONTA_BANCARIA')}
                          className={`p-2.5 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-2 ${
                            recMeio === 'CONTA_BANCARIA'
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <Landmark className="w-4 h-4" />
                          <span>🏦 Conta Bancária / PIX</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3 pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Culto / Ocasião</label>
                      <select
                        value={recCulto}
                        onChange={(e) => setRecCulto(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100"
                      >
                        <option value="Culto da Família">Culto da Família (Domingo)</option>
                        <option value="Escola Bíblica Dominical">Escola Bíblica (EBD)</option>
                        <option value="Culto de Ensino / Doutrina">Culto de Ensino</option>
                        <option value="Culto de Oração e Vitória">Culto de Oração</option>
                        <option value="Culto de Departamento">Culto de Departamento</option>
                        <option value="Santa Ceia do Senhor">Santa Ceia</option>
                        <option value="Outro Culto">Outro Culto</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Destinação / Categoria</label>
                      <select
                        value={recCategoria}
                        onChange={(e) => setRecCategoria(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100"
                      >
                        <option value="Dízimos">Dízimos</option>
                        <option value="Ofertas">Ofertas Gerais</option>
                        <option value="Ofertas Especiais">Ofertas Especiais</option>
                        <option value="Campanhas">Campanhas</option>
                        <option value="Vendas">Vendas / Cantina</option>
                        <option value="Outras">Outras Receitas</option>
                      </select>
                    </div>
                  </div>

                  {/* Alerta inteligente de compatibilidade */}
                  {(() => {
                    if (recForma === 'PIX + Dinheiro') return null;
                    const comp = validarCompatibilidadeFinanceira(recForma, recMeio);
                    if (comp.incoerente && comp.alerta) {
                      return (
                        <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[11px] font-medium flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                          <span>{comp.alerta}</span>
                        </div>
                      );
                    }
                    return null;
                  })()}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Descrição / Detalhes (Opcional)</label>
                  <input 
                    type="text"
                    placeholder="Ex: Oferta de gratidão culto de domingo"
                    value={recDescricao}
                    onChange={(e) => setRecDescricao(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-md cursor-pointer"
                  >
                    Salvar Entrada
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* MODAL 2: PAGAR ALGO (SAÍDAS COM MODELO HÍBRIDO C2)                        */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {activeModal === 'PAGAR' && (
          <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-lg p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
                  <Receipt className="w-5 h-5" />
                  <h3 className="text-base font-black text-slate-900 dark:text-white">Lançar Saída (Despesa)</h3>
                </div>
                <button onClick={() => setActiveModal(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs font-bold">
                  ✕ Fechar
                </button>
              </div>

              <form onSubmit={handleSaveDespesa} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Descrição da Despesa</label>
                  <input 
                    type="text"
                    placeholder="Ex: Compra de lâmpadas para o templo"
                    value={despDescricao}
                    onChange={(e) => setDespDescricao(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Valor (R$)</label>
                    <input 
                      type="text"
                      placeholder="0,00"
                      value={despValor}
                      onChange={(e) => { setDespValor(e.target.value); setDespConfirmarDivergencia(false); }}
                      required
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-black text-rose-600 dark:text-rose-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Data</label>
                    <input 
                      type="date"
                      value={despData}
                      onChange={(e) => setDespData(e.target.value)}
                      required
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Fornecedor / Estabelecimento</label>
                    <input 
                      type="text"
                      placeholder="Ex: Armazém Paraíba"
                      value={despFornecedor}
                      onChange={(e) => setDespFornecedor(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Categoria</label>
                    <select
                      value={despCategoria}
                      onChange={(e) => setDespCategoria(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100"
                    >
                      <option value="Manutenção do Templo">Manutenção do Templo</option>
                      <option value="Energia Elétrica">Energia Elétrica (Energisa)</option>
                      <option value="Água e Esgoto">Água e Esgoto (Cagepa)</option>
                      <option value="Internet / Telefone">Internet e Telefone</option>
                      <option value="Material de Limpeza">Material de Limpeza</option>
                      <option value="Material de Expediente">Material de Expediente</option>
                      <option value="Ação Social">Ação Social</option>
                      <option value="Insumos de Culto">Insumos de Culto (Santa Ceia)</option>
                      <option value="Outras Despesas">Outras Despesas</option>
                    </select>
                  </div>
                </div>

                {/* HML-V130-FASE3: Meio Financeiro & Forma de Pagamento da Despesa */}
                <div className="p-3.5 bg-slate-50 dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center justify-between">
                      <span>De onde saiu o dinheiro? (Meio Financeiro)</span>
                      <span className="text-[10px] font-semibold text-slate-400">Segregação de Saldos</span>
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => { setDespMeio('CAIXA_FISICO'); setDespForma('Dinheiro'); setDespConfirmarDivergencia(false); }}
                        className={`p-2.5 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-2 ${
                          despMeio === 'CAIXA_FISICO'
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <Coins className="w-4 h-4" />
                        <span>💵 Caixa Físico (Cofre)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => { setDespMeio('CONTA_BANCARIA'); setDespForma('PIX'); setDespConfirmarDivergencia(false); }}
                        className={`p-2.5 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-2 ${
                          despMeio === 'CONTA_BANCARIA'
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <Landmark className="w-4 h-4" />
                        <span>🏦 Conta Bancária / PIX</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => { setDespMeio('MISTO'); setDespForma('PIX + Dinheiro'); setDespConfirmarDivergencia(false); }}
                        className={`p-2.5 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-2 ${
                          despMeio === 'MISTO'
                            ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span>💵 + PIX Misto</span>
                      </button>
                    </div>
                  </div>

                  {despMeio === 'MISTO' && (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">Saiu do cofre (R$)</label>
                        <input type="number" min="0" step="0.01" value={despValorDinheiro} onChange={e => { setDespValorDinheiro(e.target.value); setDespConfirmarDivergencia(false); }} className="w-full px-3 py-2 rounded-xl border bg-white dark:bg-slate-900 text-xs" placeholder="0,00" />
                        <span className="text-[10px] text-slate-500">Disponível: {formatCurrency(balancoSegregado.caixaSaldo)}</span>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">Saiu do PIX (R$)</label>
                        <input type="number" min="0" step="0.01" value={despValorPix} onChange={e => { setDespValorPix(e.target.value); setDespConfirmarDivergencia(false); }} className="w-full px-3 py-2 rounded-xl border bg-white dark:bg-slate-900 text-xs" placeholder="0,00" />
                        <span className="text-[10px] text-slate-500">Disponível: {formatCurrency(balancoSegregado.bancoSaldo)}</span>
                      </div>
                    </div>
                  )}

                  <div className="pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Como foi pago? (Forma de Pagamento)</label>
                    <select
                      value={despForma}
                      onChange={(e) => {
                        const novaForma = e.target.value as FormaPagamento;
                        setDespForma(novaForma);
                        setDespMeio(novaForma === 'PIX + Dinheiro' ? 'MISTO' : sugerirMeioFinanceiro(novaForma));
                        setDespConfirmarDivergencia(false);
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100"
                    >
                      <option value="" disabled>Selecione a forma de pagamento</option>
                      <option value="Dinheiro">Dinheiro em Espécie</option>
                      <option value="PIX">PIX</option>
                      <option value="PIX + Dinheiro">PIX + Dinheiro (Misto)</option>
                      <option value="Transferência Bancária">Transferência Bancária / TED</option>
                      <option value="Cartão de Débito">Cartão de Débito</option>
                      <option value="Cartão de Crédito">Cartão de Crédito</option>
                      <option value="Boleto">Boleto Bancário</option>
                    </select>
                  </div>

                  {/* REC-082: alerta preventivo e não bloqueante para saldo por custódia */}
                  {(() => {
                    const total = Number(despValor.replace(',', '.'));
                    const dinheiro = Number(despValorDinheiro.replace(',', '.'));
                    const pix = Number(despValorPix.replace(',', '.'));
                    const excedeCofre = despMeio === 'CAIXA_FISICO' && total > balancoSegregado.caixaSaldo + 0.001;
                    const excedeBanco = despMeio === 'CONTA_BANCARIA' && total > balancoSegregado.bancoSaldo + 0.001;
                    const excedeMisto = despMeio === 'MISTO' &&
                      ((Number.isFinite(dinheiro) && dinheiro > balancoSegregado.caixaSaldo + 0.001) ||
                       (Number.isFinite(pix) && pix > balancoSegregado.bancoSaldo + 0.001));
                    if (!Number.isFinite(total) || total <= 0 || !(excedeCofre || excedeBanco || excedeMisto)) return null;
                    return (
                      <div role="alert" className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/40 text-amber-800 dark:text-amber-200 text-xs space-y-1">
                        <div className="font-bold flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          Atenção: saldo da custódia insuficiente no ERP
                        </div>
                        <p>O saldo calculado da custódia selecionada não cobre este pagamento. Como a despesa já foi realizada, informe a origem real e registre o fato; não altere a custódia para fazer o saldo fechar. O lançamento ficará sinalizado para conciliação.</p>
                        <p className="font-semibold">Cofre: {formatCurrency(balancoSegregado.caixaSaldo)} · Banco/PIX: {formatCurrency(balancoSegregado.bancoSaldo)}</p>
                        <label className="flex items-start gap-2 pt-2 border-t border-amber-500/20 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={despConfirmarDivergencia}
                            onChange={(e) => setDespConfirmarDivergencia(e.target.checked)}
                            className="mt-0.5"
                          />
                          <span>Confirmo que o pagamento já foi realizado, que esta é a origem real do recurso e que estou registrando uma pendência de conciliação — não uma transferência entre contas.</span>
                        </label>
                      </div>
                    );
                  })()}

                  {/* Alerta de compatibilidade na Despesa */}
                  {(() => {
                    const comp = validarCompatibilidadeFinanceira(despForma, despMeio);
                    if (comp.incoerente && comp.alerta) {
                      return (
                        <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[11px] font-medium flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                          <span>{comp.alerta}</span>
                        </div>
                      );
                    }
                    return null;
                  })()}
                </div>

                {/* Seletor Híbrido de Comprovante (C2) */}
                <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Comprovante do Pagamento
                  </label>
                  
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDespComprovanteModo('DIGITAL');
                        fileInputRef.current?.click();
                      }}
                      className={`p-2 rounded-xl text-xs font-bold border transition flex flex-col items-center gap-1 ${
                        despComprovanteModo === 'DIGITAL' 
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-700 dark:text-emerald-300' 
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <Camera className="w-4 h-4" />
                      <span>Foto / PDF</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setDespComprovanteModo('FISICO');
                        setDespSelectedFile(null);
                      }}
                      className={`p-2 rounded-xl text-xs font-bold border transition flex flex-col items-center gap-1 ${
                        despComprovanteModo === 'FISICO' 
                          ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-500 text-amber-700 dark:text-amber-300' 
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <FileCheck className="w-4 h-4" />
                      <span>Envelope Físico</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setDespComprovanteModo('AUSENTE');
                        setDespSelectedFile(null);
                      }}
                      className={`p-2 rounded-xl text-xs font-bold border transition flex flex-col items-center gap-1 ${
                        despComprovanteModo === 'AUSENTE' 
                          ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-500 text-rose-700 dark:text-rose-300' 
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <AlertCircle className="w-4 h-4" />
                      <span>Anexar Depois</span>
                    </button>
                  </div>

                  {despComprovanteModo === 'DIGITAL' && (
                    <div className="pt-2 flex items-center gap-2">
                      <input 
                        type="file"
                        ref={fileInputRef}
                        accept="image/*,application/pdf"
                        onChange={(e) => setDespSelectedFile(e.target.files?.[0] || null)}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full py-2 px-3 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-center gap-2 hover:bg-slate-100"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{despSelectedFile ? despSelectedFile.name : 'Selecionar Arquivo ou Foto'}</span>
                      </button>
                    </div>
                  )}

                  {despComprovanteModo === 'FISICO' && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300 pt-1">
                      ℹ️ {isSedeFilial ? 'O documento físico deve ser arquivado no envelope de tesouraria da Sede.' : 'O documento em papel deve ser colocado no envelope da congregação e entregue na Sede Administrativa.'}
                    </p>
                  )}

                  {despComprovanteModo === 'AUSENTE' && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400 pt-1">
                      ⚠️ O lançamento será salvo, mas a prestação mensal ficará bloqueada até a regularização deste comprovante.
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-xl shadow-md cursor-pointer"
                  >
                    Salvar Saída
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* MODAL 3: GERENCIAR CONTAS A PAGAR & AGENDAMENTO (C01)                     */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {activeModal === 'CONTAS_PAGAR' && (
          <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-2xl p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">Contas a Pagar e Compromissos</h3>
                  <p className="text-xs text-slate-500">Agende e consulte os pagamentos futuros {isSedeFilial ? 'da Sede' : 'da congregação'}</p>
                </div>
                <button onClick={() => { setActiveModal(null); setPayingConta(null); }} className="text-slate-400 hover:text-slate-600 text-xs font-bold">
                  ✕ Fechar
                </button>
              </div>

              {/* Abas de Navegação (C01) */}
              {!payingConta && !isDirigente && (
                <div className="flex items-center gap-2 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-2xl">
                  <button
                    type="button"
                    onClick={() => setContasPagarTab('LISTA')}
                    className={`flex-1 py-2 text-xs font-black rounded-xl transition ${
                      contasPagarTab === 'LISTA'
                        ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    📋 Próximos Pagamentos ({filialContasPagar.filter(c => c.situacao === 'Pendente').length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setContasPagarTab('NOVA')}
                    className={`flex-1 py-2 text-xs font-black rounded-xl transition ${
                      contasPagarTab === 'NOVA'
                        ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    ➕ Agendar Nova Conta
                  </button>
                </div>
              )}

              {/* Formulário de Nova Conta a Pagar (C01) */}
              {!payingConta && contasPagarTab === 'NOVA' && (
                <form onSubmit={handleSaveNovaContaPagar} className="space-y-4 pt-1">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Descrição da Conta</label>
                    <input 
                      type="text"
                      placeholder="Ex: Conta de Energia - Templo Sede Local"
                      value={contaDescricao}
                      onChange={(e) => setContaDescricao(e.target.value)}
                      required
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Favorecido / Fornecedor</label>
                      <input 
                        type="text"
                        placeholder="Ex: Energisa Paraíba"
                        value={contaFornecedor}
                        onChange={(e) => setContaFornecedor(e.target.value)}
                        required
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Categoria</label>
                      <select
                        value={contaCategoria}
                        onChange={(e) => setContaCategoria(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100"
                      >
                        <option value="Contas Fixas (Água/Luz)">Energia Elétrica / Água</option>
                        <option value="Aluguel de Imóvel">Aluguel do Imóvel</option>
                        <option value="Internet / Telefonia">Internet / Telefonia</option>
                        <option value="Manutenção do Templo">Manutenção e Reformas</option>
                        <option value="Material de Limpeza">Material de Limpeza / Consumo</option>
                        <option value="Fornecedores Diversos">Outros Fornecedores</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Valor (R$)</label>
                      <input 
                        type="text"
                        placeholder="0,00"
                        value={contaValor}
                        onChange={(e) => setContaValor(e.target.value)}
                        required
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-black text-rose-600 dark:text-rose-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Data de Vencimento</label>
                      <input 
                        type="date"
                        value={contaVencimento}
                        onChange={(e) => setContaVencimento(e.target.value)}
                        required
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Recorrência</label>
                      <select
                        value={contaRecorrencia}
                        onChange={(e) => setContaRecorrencia(e.target.value as any)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100"
                      >
                        <option value="Mensal">Mensal (Todo Mês)</option>
                        <option value="Nenhuma">Única (Sem Repetição)</option>
                        <option value="Semanal">Semanal</option>
                        <option value="Anual">Anual</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setContasPagarTab('LISTA')}
                      className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmittingConta}
                      className="px-5 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl shadow-md cursor-pointer"
                    >
                      {isSubmittingConta ? 'Agendando...' : 'Agendar Pagamento'}
                    </button>
                  </div>
                </form>
              )}

              {/* Fluxo de Quitação Ativo */}
              {payingConta && (
                <div className="p-4 bg-emerald-50/50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400 block">Quitar Pagamento</span>
                      <h4 className="text-sm font-black text-slate-900 dark:text-white">{payingConta.descricao}</h4>
                      <span className="text-xs text-slate-500">Fornecedor: {payingConta.fornecedor} | Vencimento: {new Date(payingConta.vencimento + 'T00:00:00').toLocaleDateString('pt-BR')}</span>
                    </div>
                    <div className="text-base font-black text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(payingConta.valor)}
                    </div>
                  </div>

                  {/* HML-V130-FASE3: Meio Financeiro na Quitação */}
                  <div className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-emerald-200 dark:border-emerald-700/60 space-y-2.5">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      Origem do Pagamento (Meio Financeiro)
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPayingMeio('CONTA_BANCARIA')}
                        className={`p-2 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-1.5 ${
                          payingMeio === 'CONTA_BANCARIA'
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                            : 'bg-slate-50 dark:bg-slate-700/50 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-600'
                        }`}
                      >
                        <Landmark className="w-3.5 h-3.5" />
                        <span>🏦 Bancário / PIX</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPayingMeio('CAIXA_FISICO')}
                        className={`p-2 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-1.5 ${
                          payingMeio === 'CAIXA_FISICO'
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                            : 'bg-slate-50 dark:bg-slate-700/50 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-600'
                        }`}
                      >
                        <Coins className="w-3.5 h-3.5" />
                        <span>💵 Caixa Físico (Cofre)</span>
                      </button>
                    </div>

                    <div className="pt-1">
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">Forma de Pagamento</label>
                      <select
                        value={payingForma}
                        onChange={(e) => {
                          const novaForma = e.target.value as FormaPagamento;
                          setPayingForma(novaForma);
                          setPayingMeio(sugerirMeioFinanceiro(novaForma));
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-xs font-medium text-slate-800 dark:text-slate-100"
                      >
                        <option value="PIX">PIX</option>
                        <option value="Transferência Bancária">Transferência Bancária / TED</option>
                        <option value="Boleto">Boleto Bancário</option>
                        <option value="Cartão de Débito">Cartão de Débito</option>
                        <option value="Cartão de Crédito">Cartão de Crédito</option>
                        <option value="Dinheiro">Dinheiro em Espécie</option>
                      </select>
                    </div>

                    {/* Alerta de compatibilidade na Quitação */}
                    {(() => {
                      const comp = validarCompatibilidadeFinanceira(payingForma, payingMeio);
                      if (comp.incoerente && comp.alerta) {
                        return (
                          <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[10px] font-medium flex items-center gap-1">
                            <AlertCircle className="w-3 h-3 shrink-0 text-amber-600" />
                            <span>{comp.alerta}</span>
                          </div>
                        );
                      }
                      return null;
                    })()}
                  </div>

                  <div className="space-y-2 pt-2 border-t border-emerald-200/60 dark:border-emerald-800/60">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">Como está o comprovante do pagamento?</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPayingComprovanteModo('DIGITAL')}
                        className={`p-2 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-2 ${
                          payingComprovanteModo === 'DIGITAL' 
                            ? 'bg-emerald-600 text-white border-emerald-600' 
                            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300'
                        }`}
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>Foto / Anexo Digital</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => { setPayingComprovanteModo('FISICO'); setPayingFile(null); }}
                        className={`p-2 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-2 ${
                          payingComprovanteModo === 'FISICO' 
                            ? 'bg-amber-600 text-white border-amber-600' 
                            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300'
                        }`}
                      >
                        <FileCheck className="w-3.5 h-3.5" />
                        <span>Envelope Físico</span>
                      </button>
                    </div>

                    {payingComprovanteModo === 'DIGITAL' && (
                      <div className="pt-2">
                        <input 
                          type="file"
                          ref={payFileInputRef}
                          accept="image/*,application/pdf"
                          onChange={(e) => setPayingFile(e.target.files?.[0] || null)}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => payFileInputRef.current?.click()}
                          className="w-full py-2 px-3 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-center gap-2"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{payingFile ? payingFile.name : 'Selecionar Arquivo ou Foto do Comprovante'}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setPayingConta(null)}
                      className="px-3 py-1.5 text-xs font-bold text-slate-600 dark:text-slate-400"
                    >
                      Voltar à lista
                    </button>
                    <button
                      type="button"
                      disabled={isPayingConta}
                      onClick={handleExecutePagarConta}
                      className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
                    >
                      {isPayingConta ? 'Processando Quitação...' : 'Confirmar Pagamento e Gerar Despesa'}
                    </button>
                  </div>
                </div>
              )}

              {/* Listagem das Contas a Pagar */}
              {!payingConta && contasPagarTab === 'LISTA' && (
                <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                  {filialContasPagar.length === 0 ? (
                    <div className="p-6 text-center text-slate-400 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700">
                      <Calendar className="w-8 h-8 mx-auto mb-1.5 text-slate-400" />
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-300">Nenhuma conta cadastrada para {isSedeFilial ? 'a Sede' : 'esta congregação'}.</p>
                      <span className="text-[11px] text-slate-500">Clique na aba "Agendar Nova Conta" acima para agendar compromissos futuros.</span>
                    </div>
                  ) : (
                    filialContasPagar.map(conta => (
                      <div 
                        key={conta.id}
                        className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-xs font-bold text-slate-900 dark:text-white">{conta.descricao}</h4>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              conta.situacao === 'Pago' ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300' : 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                            }`}>
                              {conta.situacao}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Fornecedor: {conta.fornecedor} • Vencimento: {new Date(conta.vencimento + 'T00:00:00').toLocaleDateString('pt-BR')} • {conta.recorrencia || 'Mensal'}
                          </p>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="text-sm font-black text-slate-900 dark:text-white">{formatCurrency(conta.valor)}</span>
                          {conta.situacao === 'Pendente' && !isDirigente && (
                            <button
                              onClick={() => {
                                setPayingConta(conta);
                                setPayingComprovanteModo('DIGITAL');
                                setPayingFile(null);
                              }}
                              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition cursor-pointer shadow-xs"
                            >
                              Pagar
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* MODAL 4: MEUS COMPROVANTES (REGULARIZAÇÃO C2 / C3.4)                       */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {activeModal === 'COMPROVANTES' && (
          <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-2xl p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-black text-slate-900 dark:text-white">Meus Comprovantes</h3>
                    <input 
                      type="month"
                      value={selectedMonth}
                      onChange={(e) => setSelectedMonth(e.target.value)}
                      className="px-2 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                      title="Alterar mês de referência dos comprovantes"
                    />
                  </div>
                  <p className="text-xs text-slate-500">Gestão e regularização de comprovantes das saídas {isSedeFilial ? 'da Sede' : 'da congregação'}</p>
                </div>
                <button onClick={() => { setActiveModal(null); setRegularizingDespesa(null); setRegularizingFile(null); }} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs font-bold cursor-pointer">
                  ✕ Fechar
                </button>
              </div>

              {/* Alerta de comprovantes pendentes em outras competências */}
              {(() => {
                const pendentesOutrosMeses = despesas.filter(d => 
                  d.filialId === currentFilial.id && 
                  !d.cancelado && 
                  obterCompetenciaDespesa(d) !== selectedMonth && 
                  !d.comprovanteUrl && !d.comprovantePath && 
                  d.comprovanteEstado !== 'FISICO' && d.comprovanteTipo !== 'FISICO_ENVELOPE' && 
                  d.comprovanteEstado !== 'VALIDADO' && d.comprovanteEstado !== 'EM_CONFERENCIA'
                );
                if (pendentesOutrosMeses.length === 0) return null;
                const mesesPendentes = Array.from(new Set(pendentesOutrosMeses.map(d => obterCompetenciaDespesa(d)))).filter(Boolean);
                return (
                  <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs">
                    <span className="text-amber-800 dark:text-amber-300 font-medium">
                      ⚠️ Há <strong>{pendentesOutrosMeses.length}</strong> comprovante(s) pendente(s) em outro(s) mês(es):
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {mesesPendentes.map(m => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setSelectedMonth(m)}
                          className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg text-[11px] cursor-pointer transition"
                        >
                          Ver {m}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Filtros por Situação de Comprovante */}
              {!regularizingDespesa && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  <button
                    type="button"
                    onClick={() => setComprovanteFiltro('TODOS')}
                    className={`px-3 py-1 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                      comprovanteFiltro === 'TODOS'
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                    }`}
                  >
                    Todos ({filialDespesas.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setComprovanteFiltro('AUSENTES')}
                    className={`px-3 py-1 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                      comprovanteFiltro === 'AUSENTES'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-400 hover:bg-rose-100'
                    }`}
                  >
                    🔴 Ausentes ({todasDespesasAusentesFilial.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setComprovanteFiltro('FISICOS')}
                    className={`px-3 py-1 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                      comprovanteFiltro === 'FISICOS'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 hover:bg-amber-100'
                    }`}
                  >
                    🟡 Físicos ({pendencias.comprovantesFisicos.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setComprovanteFiltro('DIGITAIS')}
                    className={`px-3 py-1 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                      comprovanteFiltro === 'DIGITAIS'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100'
                    }`}
                  >
                    🟢 Digitais / Validados ({Math.max(0, filialDespesas.length - pendencias.despesasAusentes.length - pendencias.comprovantesFisicos.length)})
                  </button>
                </div>
              )}

              {regularizingDespesa ? (
                <div className="p-4 bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400 block">Regularizar Comprovante</span>
                    <button 
                      type="button"
                      onClick={() => { setRegularizingDespesa(null); setRegularizingFile(null); }}
                      className="text-xs font-bold text-slate-500 hover:text-slate-700 cursor-pointer"
                    >
                      ← Voltar à lista
                    </button>
                  </div>
                  <h4 className="text-sm font-black text-slate-900 dark:text-white">{regularizingDespesa.descricao}</h4>
                  <p className="text-xs text-slate-500">Valor: {formatCurrency(regularizingDespesa.valor)} • Fornecedor: {regularizingDespesa.fornecedor}</p>

                  <div className="pt-2 space-y-3">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">Escolha a forma de comprovação:</label>
                    <input 
                      type="file"
                      ref={regFileInputRef}
                      accept="image/*,application/pdf"
                      onChange={(e) => setRegularizingFile(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => regFileInputRef.current?.click()}
                        className="p-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition"
                      >
                        <Upload className="w-4 h-4" />
                        <span className="truncate max-w-[200px]">{regularizingFile ? regularizingFile.name : 'Anexar Foto / PDF'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleExecuteRegularizacao}
                        className="p-3 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition"
                      >
                        <FileCheck className="w-4 h-4" />
                        <span>Declarar Envelope Físico</span>
                      </button>
                    </div>

                    {regularizingFile && (
                      <div className="pt-2 flex justify-end">
                        <button
                          type="button"
                          onClick={handleExecuteRegularizacao}
                          className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer transition flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Salvar Anexo Digital
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                  {(() => {
                    // Filtrar conforme pílula ativa e ordenar com Ausentes prioritariamente no topo
                    // COR-003 / R02-B: AUSENTES busca no universo completo da filial (paridade estrita com o sino)
                    // TODOS, FISICOS e DIGITAIS preservam o filtro mensal de filialDespesas
                    let lista = [...filialDespesas];
                    if (comprovanteFiltro === 'AUSENTES') {
                      lista = todasDespesasAusentesFilial;
                    } else if (comprovanteFiltro === 'FISICOS') {
                      lista = lista.filter(d => d.comprovanteEstado === 'FISICO' || d.comprovanteTipo === 'FISICO_ENVELOPE');
                    } else if (comprovanteFiltro === 'DIGITAIS') {
                      lista = lista.filter(d => {
                        const isFisico = d.comprovanteEstado === 'FISICO' || d.comprovanteTipo === 'FISICO_ENVELOPE';
                        const isValidado = d.comprovanteEstado === 'VALIDADO';
                        const isEmConferencia = d.comprovanteEstado === 'EM_CONFERENCIA';
                        const hasAttachment = Boolean(d.comprovanteUrl || d.comprovantePath);
                        return isValidado || isEmConferencia || (!isFisico && hasAttachment);
                      });
                    }

                    const sortedList = [...lista].sort((a, b) => {
                      const aAusente = !a.comprovanteUrl && !a.comprovantePath && a.comprovanteEstado !== 'FISICO' && a.comprovanteTipo !== 'FISICO_ENVELOPE' && a.comprovanteEstado !== 'VALIDADO' && a.comprovanteEstado !== 'EM_CONFERENCIA';
                      const bAusente = !b.comprovanteUrl && !b.comprovantePath && b.comprovanteEstado !== 'FISICO' && b.comprovanteTipo !== 'FISICO_ENVELOPE' && b.comprovanteEstado !== 'VALIDADO' && b.comprovanteEstado !== 'EM_CONFERENCIA';
                      if (aAusente && !bAusente) return -1;
                      if (!aAusente && bAusente) return 1;
                      return (b.data || '').localeCompare(a.data || '');
                    });

                    if (sortedList.length === 0) {
                      return (
                        <p className="text-xs text-slate-400 text-center py-6">
                          {comprovanteFiltro === 'AUSENTES'
                            ? (isSedeFilial ? 'Nenhum comprovante pendente na Sede.' : 'Nenhum comprovante pendente na congregação.')
                            : comprovanteFiltro === 'TODOS' && filialDespesas.length === 0
                            ? 'Nenhuma despesa registrada neste mês.'
                            : `Nenhum comprovante correspondente ao filtro selecionado (${comprovanteFiltro.toLowerCase()}).`}
                        </p>
                      );
                    }

                    return sortedList.map(desp => {
                      const isFisico = desp.comprovanteEstado === 'FISICO' || desp.comprovanteTipo === 'FISICO_ENVELOPE';
                      const isValidado = desp.comprovanteEstado === 'VALIDADO';
                      const isEmConferencia = desp.comprovanteEstado === 'EM_CONFERENCIA';
                      const hasDigitalFile = Boolean(desp.comprovanteUrl || desp.comprovantePath);
                      const isAusente = !isFisico && !isValidado && !isEmConferencia && !hasDigitalFile;

                      return (
                        <div 
                          key={desp.id}
                          className={`p-3 rounded-2xl border transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                            isAusente 
                              ? 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/60' 
                              : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="text-xs font-bold text-slate-900 dark:text-white">{desp.descricao}</h4>
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                isAusente ? 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300' :
                                isFisico ? 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300' :
                                isEmConferencia ? 'bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300' :
                                isValidado ? 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300' :
                                'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                              }`}>
                                {isAusente ? '🔴 AUSENTE' : isFisico ? '🟡 FÍSICO (ENVELOPE)' : isEmConferencia ? '🟣 EM AUDITORIA' : isValidado ? '✔ VALIDADO' : '🟢 DIGITAL'}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {desp.fornecedor} • {desp.data ? new Date(desp.data + 'T00:00:00').toLocaleDateString('pt-BR') : '-'} • {formatCurrency(desp.valor)}
                              {(() => {
                                const compDespesa = obterCompetenciaDespesa(desp);
                                return compDespesa && (compDespesa !== selectedMonth || desp.isExecucaoRepassePendente) ? (
                                  <span className="ml-1.5 px-1.5 py-0.5 text-[9px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 rounded-md">
                                    Comp: {compDespesa}
                                  </span>
                                ) : null;
                              })()}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {hasDigitalFile && (desp.comprovantePath || desp.comprovanteUrl) && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const target = desp.comprovantePath || desp.comprovanteUrl;
                                  if (!target) return;
                                  try {
                                    const signed = await databaseService.getSignedComprovanteUrl(target);
                                    if (signed) window.open(signed, '_blank');
                                  } catch (e) {
                                    console.error('Erro ao abrir comprovante:', e);
                                  }
                                }}
                                className="px-2.5 py-1.5 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                              >
                                <Paperclip className="w-3.5 h-3.5" />
                                Ver
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setRegularizingDespesa(desp);
                                setRegularizingFile(null);
                              }}
                              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                                isAusente
                                  ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-xs'
                                  : 'bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-slate-800 dark:text-slate-200'
                              }`}
                            >
                              <Paperclip className="w-3.5 h-3.5" />
                              {isAusente ? 'Anexar Comprovante' : 'Trocar Comprovante'}
                            </button>
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* MODAL 5: PRESTAÇÃO DE CONTAS / CONFERÊNCIA & GOVERNANÇA (C04 & C05)        */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {activeModal === 'PRESTACAO' && (
          <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-2xl p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    {isDirigente ? 'Conferência da Prestação de Contas' : (isSedeFilial ? 'Fechamento Mensal da Sede' : 'Prestação de Contas')} ({selectedMonth})
                  </h3>
                  <p className="text-xs text-slate-500">{currentFilial.name}</p>
                </div>
                <button onClick={() => setActiveModal(null)} className="text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer">
                  ✕ Fechar
                </button>
              </div>

              <div className="space-y-3">
                {/* 🛡️ PAINEL DE PRONTIDÃO DA PRESTAÇÃO MENSAL (HML-2026-056) */}
                <PainelProntidaoPrestacao
                  selectedMonth={selectedMonth}
                  currentFilial={currentFilial}
                  currentUser={currentUser}
                  receitas={receitas}
                  despesas={despesas}
                  fechamentosCulto={fechamentosCulto}
                  transferenciasEmergenciais={transferenciasEmergenciais}
                  prestacaoDoMes={filialPrestacaoDoMes}
                  saldoCaixaFisico={balancoSegregado.caixaSaldo}
                  saldoBancoPix={balancoSegregado.bancoSaldo}
                  onAbrirComprovantes={() => setActiveModal('COMPROVANTES')}
                  onAbrirFechamentoCulto={() => setActiveModal('FECHAMENTO_CULTO')}
                  onAbrirTransferencias={() => setActiveModal('TRANSFERENCIA_EMERGENCIAL')}
                  onAbrirDespesas={() => { setExtratoTipoFiltro('SAIDA'); setActiveModal('EXTRATO'); }}
                  onAbrirCaixa={() => setActiveModal('EXTRATO')}
                  onAbrirExtrato={() => setActiveModal('EXTRATO')}
                />

                {/* Protocolo & Status de Governança */}
                <div className="p-3.5 bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 rounded-2xl space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Protocolo Canônico:</span>
                    <span className="font-mono font-black text-indigo-700 dark:text-indigo-300">
                      {filialPrestacaoDoMes?.protocolo || `#ST-${selectedMonth.replace('-', '')}-${currentFilial.id.slice(0, 4).toUpperCase()}-CANON`}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-500">Situação Geral:</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                      filialPrestacaoDoMes?.numeroHomologacao || filialPrestacaoDoMes?.situacao === 'Homologada pela Sede' || filialPrestacaoDoMes?.situacao === 'Aprovada'
                        ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                        : filialPrestacaoDoMes?.situacao === 'Rejeitada / Devolvida'
                        ? 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                        : filialPrestacaoDoMes?.situacao === 'Enviada' || filialPrestacaoDoMes?.situacao === 'Em análise'
                        ? 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300'
                        : 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                    }`}>
                      {filialPrestacaoDoMes?.numeroHomologacao ? 'Homologada pela Sede' : (filialPrestacaoDoMes?.situacao || 'Em Elaboração')}
                    </span>
                  </div>

                  {/* Status da Ciência do Dirigente Local */}
                  <div className="pt-2 border-t border-indigo-200/60 dark:border-indigo-800/60">
                    {filialPrestacaoDoMes?.governancaDirigente?.cienciaStatus === 'Ciência Concedida' || filialPrestacaoDoMes?.vistoDirigenteLocal ? (
                      <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                        <div>
                          <span>{isSedeFilial ? 'Visto Formal Concedido pela Presidência / Sede' : 'Ciência Formal Concedida pelo Dirigente da Congregação'}</span>
                          <span className="block text-[10px] font-normal text-slate-500 dark:text-slate-400">
                            {filialPrestacaoDoMes.dirigenteNomeVisto || filialPrestacaoDoMes.governancaDirigente?.cienciaAssinatura?.nome || (isSedeFilial ? 'Pastor Presidente / Sede' : 'Dirigente da Congregação')} • {
                              filialPrestacaoDoMes.governancaDirigente?.cienciaAssinatura?.dataHora
                              || (filialPrestacaoDoMes.dataVistoDirigente && /^\d{2}\/\d{2}\/\d{4}/.test(filialPrestacaoDoMes.dataVistoDirigente)
                                  ? filialPrestacaoDoMes.dataVistoDirigente
                                  : filialPrestacaoDoMes.dataVistoDirigente
                                  ? new Date(filialPrestacaoDoMes.dataVistoDirigente).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
                                  : '11/09/2026 10:15')
                            }
                          </span>
                        </div>
                      </div>
                    ) : filialPrestacaoDoMes?.governancaDirigente?.resultadoConferencia === 'Devolvo para correção' || filialPrestacaoDoMes?.situacao === 'Rejeitada / Devolvida' ? (
                      <div className="p-2 bg-rose-100/80 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 rounded-xl space-y-1">
                        <div className="flex items-center gap-1.5 text-rose-800 dark:text-rose-200 font-bold text-xs">
                          <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                          <span>{isSedeFilial ? 'Devolvida pela Presidência / Sede para Correção' : 'Devolvida pelo Dirigente para Correção'}</span>
                        </div>
                        <p className="text-[11px] text-rose-700 dark:text-rose-300 italic">
                          "{filialPrestacaoDoMes.governancaDirigente?.motivoReprovacao || filialPrestacaoDoMes.observacoes || (isSedeFilial ? 'Correção solicitada pela Presidência / Sede.' : 'Correção solicitada pelo Dirigente Local.')}"
                        </p>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 text-[11px] font-bold">
                        <Clock className="w-4 h-4 text-amber-600 flex-shrink-0" />
                        <span>{isSedeFilial ? 'Aguardando Visto Formal da Presidência / Sede' : 'Aguardando Ciência Formal do Dirigente da Congregação'}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Resumo Financeiro e Reconciliação dos Saldos */}
                <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">Saldo anterior transportado:</span>
                    <strong className="text-slate-700 dark:text-slate-300 font-bold">{formatCurrency(saldoInicialTransportado)}</strong>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">Entradas do mês:</span>
                    <strong className="text-emerald-600 font-bold">{formatCurrency(totalReceitas)}</strong>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">Saídas do mês:</span>
                    <strong className="text-rose-600 font-bold">{formatCurrency(totalDespesas)}</strong>
                  </div>
                  <div className="flex justify-between text-xs pt-1.5 border-t border-dashed border-slate-200 dark:border-slate-700">
                    <span className="text-slate-500">Resultado das movimentações:</span>
                    <strong className={`font-bold ${
                      balancoSegregado.totalSaldo < 0 
                        ? 'text-rose-600 dark:text-rose-400' 
                        : saldoMes >= 0 
                        ? 'text-emerald-600 dark:text-emerald-400' 
                        : 'text-slate-700 dark:text-slate-300'
                    }`}>
                      {formatCurrency(saldoMes)}
                    </strong>
                  </div>
                  <div className="flex justify-between items-baseline text-sm font-black pt-2 border-t border-slate-200 dark:border-slate-700">
                    <span className="text-slate-800 dark:text-slate-100">Saldo final disponível:</span>
                    <span className={balancoSegregado.totalSaldo >= 0 ? 'text-emerald-600 dark:text-emerald-400 text-base' : 'text-rose-600 dark:text-rose-400 text-base'}>
                      {formatCurrency(balancoSegregado.totalSaldo)}
                    </span>
                  </div>
                </div>

                {/* Status e Transparência do Repasse Institucional (Visível apenas para Congregações) */}
                {!isSedeFilial && (
                  <div className="p-3.5 bg-indigo-50/70 dark:bg-indigo-950/40 rounded-2xl border border-indigo-200 dark:border-indigo-800/60 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-indigo-950 dark:text-indigo-200 flex items-center gap-1.5">
                        <Landmark className="w-4 h-4 text-indigo-600" />
                        Repasse Institucional ({repasseCalculo.aliquotaAplicada}%)
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        isRepasseLiquidado(repasseCalculo.status) 
                          ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300' 
                          : repasseCalculo.status === 'ISENTO' 
                          ? 'bg-slate-200 dark:bg-slate-800 text-slate-700' 
                          : 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                      }`}>
                        {!ledgerCreditoConfirmado ? 'Bloqueado — ledger não confirmado' :
                         isRepasseLiquidado(repasseCalculo.status) ? '✓ Quitado' :
                         repasseCalculo.status === 'ISENTO' ? 'Isento' : 'Pendente'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-indigo-200/60 dark:border-indigo-800/60 text-[11px]">
                      <div>
                        <span className="text-slate-500 block">Constituído:</span>
                        <strong className="text-slate-800 dark:text-slate-200">{ledgerCreditoConfirmado ? formatCurrency(repasseCalculo.repasseConstituido) : '—'}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Transferido:</span>
                        <strong className="text-emerald-600">{ledgerCreditoConfirmado ? formatCurrency(repasseCalculo.repasseJaPago) : '—'}</strong>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Alerta Inline de Bloqueio de Envio por Pendência de Comprovantes */}
              {pendencias.despesasAusentes.length > 0 && !isDirigente && filialPrestacaoDoMes?.situacao !== 'Homologada pela Sede' && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-2xl flex items-center gap-2.5 text-xs text-rose-800 dark:text-rose-200 font-semibold">
                  <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                  <span>Envio bloqueado: existem comprovantes pendentes. Regularize os comprovantes antes de enviar a prestação para a Sede.</span>
                </div>
              )}

              {/* Ações Diferenciadas por Perfil */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleImprimirREP008}
                    className="px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-300 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                    title="Imprimir ou salvar PDF oficial REP-008"
                  >
                    <Printer className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Imprimir REP-008</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="px-3.5 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 rounded-xl cursor-pointer"
                  >
                    Fechar
                  </button>
                </div>

                {/* BOTÕES DIFERENCIADOS: DIRIGENTE (GOVERNANÇA) vs TESOUREIROS (OPERAÇÃO) */}
                {isDirigente ? (
                  <div className="flex items-center gap-2">
                    {filialPrestacaoDoMes?.situacao !== 'Homologada pela Sede' && !isPeriodoFechado && !isHomologadaSede && (
                      <button
                        type="button"
                        onClick={() => setShowDevolucaoModal(true)}
                        className="px-3 py-2 text-xs font-bold bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-700 rounded-xl transition cursor-pointer flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Devolver para Correção</span>
                      </button>
                    )}

                    {isHomologadaSede ? (
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-black bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/60 rounded-xl shadow-xs">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          <span>Homologada pela Sede (v{versaoVigente})</span>
                        </div>
                        {solicitacaoRetifPendente ? (
                          <div className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-xs text-amber-900 dark:text-amber-200 font-bold flex items-center gap-1.5">
                            <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
                            <span>Retificação Pendente (v{versaoVigente + 1})</span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            id="btn-solicitar-retificacao-dirigente"
                            onClick={() => {
                              setShowModalRetificacaoCompetencia(true);
                              setRetificacaoCompetenciaForm({ password: '', justificativa: '', descricaoAlteracao: '' });
                            }}
                            className="px-3.5 py-2 text-xs font-bold bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 rounded-xl transition cursor-pointer flex items-center gap-1.5"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Solicitar Retificação Formal (v{versaoVigente + 1})</span>
                          </button>
                        )}
                      </div>
                    ) : (filialPrestacaoDoMes?.governancaDirigente?.cienciaStatus === 'Ciência Concedida' || filialPrestacaoDoMes?.vistoDirigenteLocal || filialPrestacaoDoMes?.situacao === 'Homologada pelo Dirigente') ? (
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-black bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/60 rounded-xl shadow-xs">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          <span>Ciência Concedida</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (filialPrestacaoDoMes?.governancaDirigente?.parecerDirigente) {
                              setCienciaObservacao(filialPrestacaoDoMes.governancaDirigente.parecerDirigente);
                            }
                            setShowCienciaConfirmModal(true);
                          }}
                          className="px-2.5 py-2 text-xs font-bold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer"
                          title="Atualizar parecer da ciência formal"
                        >
                          Atualizar Parecer
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        {/* GATILHO TEMPORÁRIO — RECONCILIAÇÃO DA CIÊNCIA HISTÓRICA (HML-COR-CIENCIA-FILIAL10) */}
                        {currentUser.role === 'DIRIGENTE_LOCAL' && currentFilial.id === 'FILIAL_10' && selectedMonth === '2026-09' && (
                          <button
                            type="button"
                            id="btn-reconciliar-ciencia-historica"
                            onClick={async () => {
                              try {
                                setIsReconcilingScience(true);
                                const res = await reconcileHistoricalScienceFilial10_202609(currentUser);
                                if (res.success) {
                                  showToast(res.message, 'success');
                                  if (res.prestacao) {
                                    setLocalPrestacoesOverrides(prev => ({
                                      ...prev,
                                      [`${currentFilial.id}_${selectedMonth}`]: res.prestacao!
                                    }));
                                  }
                                }
                              } catch (err: any) {
                                showToast(`Erro na Reconciliação: ${err.message || err}`, 'error');
                              } finally {
                                setIsReconcilingScience(false);
                              }
                            }}
                            disabled={isReconcilingScience}
                            className="px-3.5 py-2 text-xs font-black uppercase tracking-wider bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-md transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                            title="Reconciliar Ciência Histórica de 01/10/2026 15:32:37"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>{isReconcilingScience ? 'Reconciliando...' : 'RECONCILIAR CIÊNCIA HISTÓRICA — USO ADMINISTRATIVO'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setCienciaObservacao('');
                            setShowCienciaConfirmModal(true);
                          }}
                          className="px-4 py-2 text-xs font-black bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-xl shadow-md transition cursor-pointer flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Dar Ciência</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : isHomologadaSede ? (
                  <div className="flex items-center gap-2">
                    {solicitacaoRetifPendente ? (
                      <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-xs">
                        <div className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                          <RotateCcw className="h-3.5 w-3.5 text-amber-600" />
                          <span>Solicitação de Retificação Formal Pendente (v{versaoVigente + 1})</span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                          Enviada por <strong>{solicitacaoRetifPendente.solicitadoPor}</strong> em {solicitacaoRetifPendente.dataHora}. Aguardando análise e autorização formal da Sede / Conselho Fiscal.
                        </p>
                      </div>
                    ) : (
                      <button
                        type="button"
                        id="btn-solicitar-retificacao-tesouraria"
                        onClick={() => {
                          setShowModalRetificacaoCompetencia(true);
                          setRetificacaoCompetenciaForm({ password: '', justificativa: '', descricaoAlteracao: '' });
                        }}
                        className="px-4 py-2 text-xs font-bold bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 rounded-xl shadow-xs transition cursor-pointer flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Solicitar Retificação Formal da Competência Fechada (v{versaoVigente + 1})</span>
                      </button>
                    )}
                  </div>
                ) : (
                  filialPrestacaoDoMes?.situacao !== 'Homologada pela Sede' && 
                  !isSedeFilial && 
                  (filialPrestacaoDoMes?.situacao === 'Em elaboração' || 
                   filialPrestacaoDoMes?.situacao === 'Rejeitada / Devolvida' || 
                   filialPrestacaoDoMes?.situacao === 'Reaberta' ||
                   !filialPrestacaoDoMes) && (
                    <button
                      type="button"
                      onClick={handleSendPrestacaoDireta}
                      className="px-5 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-md cursor-pointer flex items-center justify-center gap-2"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{filialPrestacaoDoMes?.situacao === 'Enviada' ? 'Reenviar à Sede' : 'Enviar à Sede'}</span>
                    </button>
                  )
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* MODAL DE SOLICITAÇÃO DE RETIFICAÇÃO FORMAL DA COMPETÊNCIA FECHADA (HML-OPERACIONAL-002-R2) */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {showModalRetificacaoCompetencia && (
          <div className="fixed inset-0 z-60 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-xl p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2.5 rounded-2xl bg-amber-500/20 text-amber-500 border border-amber-500/30">
                    <RotateCcw className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-900 dark:text-white">
                      Retificação Formal da Competência Fechada ({selectedMonth})
                    </h3>
                    <p className="text-xs text-slate-500">{currentFilial.name} • Protocolo de Governança Institucional</p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowModalRetificacaoCompetencia(false)} 
                  className="text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
                >
                  ✕ Fechar
                </button>
              </div>

              {/* Aviso Institucional de Integridade SSOT */}
              <div className="p-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 space-y-1.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                <div className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-amber-600 shrink-0" />
                  Protocolo de Governança e Integridade SSOT
                </div>
                <p className="text-[11px]">
                  A competência está fechada. A alteração será realizada mediante fluxo formal de retificação e gerará a nova versão <strong>v{versaoVigente + 1}</strong>. A versão original <strong>v{versaoVigente}</strong> e seu respectivo hash criptográfico <code className="bg-amber-100 dark:bg-amber-900/50 px-1 py-0.5 rounded text-[10px] font-mono font-bold">{hashFechamentoVigente}</code> permanecerão integralmente preservados para fins de auditoria financeira, gerencial e histórica.
                </p>
              </div>

              {/* Metadados da Competência */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
                <div>
                  <span className="text-slate-400 uppercase text-[9px] font-bold block">Unidade</span>
                  <span className="font-bold text-slate-700 dark:text-slate-200 truncate block">{currentFilial.name}</span>
                </div>
                <div>
                  <span className="text-slate-400 uppercase text-[9px] font-bold block">Competência</span>
                  <span className="font-bold text-slate-700 dark:text-slate-200 block">{selectedMonth}</span>
                </div>
                <div>
                  <span className="text-slate-400 uppercase text-[9px] font-bold block">Versão Atual</span>
                  <span className="font-bold text-slate-700 dark:text-slate-200 block">v{versaoVigente} (Ativa)</span>
                </div>
                <div>
                  <span className="text-slate-400 uppercase text-[9px] font-bold block">Hash Original</span>
                  <span className="font-mono text-slate-700 dark:text-slate-200 truncate block font-bold text-[10px]">{hashFechamentoVigente}</span>
                </div>
              </div>

              <div className="space-y-3 pt-1">
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    1. Motivo Obrigatório da Retificação <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    id="input-motivo-retificacao-tesouraria"
                    value={retificacaoCompetenciaForm.justificativa}
                    onChange={e => setRetificacaoCompetenciaForm(prev => ({ ...prev, justificativa: e.target.value }))}
                    placeholder="Ex: Correção de comprovante de despesa enviado com valor divergente do recibo fiscal..."
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-hidden min-h-[70px]"
                  />
                  <span className="text-[10px] text-slate-400">Mínimo de 10 caracteres.</span>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    2. Descrição Detalhada da Alteração Pretendida <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    id="input-descricao-alteracao-tesouraria"
                    value={retificacaoCompetenciaForm.descricaoAlteracao}
                    onChange={e => setRetificacaoCompetenciaForm(prev => ({ ...prev, descricaoAlteracao: e.target.value }))}
                    placeholder="Descreva exatamente o que precisa ser ajustado (ex: Substituir recibo manual pela Nota Fiscal emitida)..."
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-hidden min-h-[70px]"
                  />
                  <span className="text-[10px] text-slate-400">Mínimo de 10 caracteres.</span>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    3. Senha do Usuário Autenticado (Reautenticação Obrigatória) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="input-senha-retificacao-tesouraria"
                    type="password"
                    value={retificacaoCompetenciaForm.password}
                    onChange={e => setRetificacaoCompetenciaForm(prev => ({ ...prev, password: e.target.value }))}
                    placeholder="Digite sua senha de acesso..."
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-hidden"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowModalRetificacaoCompetencia(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  id="btn-confirmar-solicitar-retificacao-tesouraria"
                  onClick={handleConfirmarRetificacaoCompetencia}
                  className="px-4 py-2 text-xs font-black bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-xl shadow-md transition cursor-pointer flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Registrar Solicitação de Retificação Formal (v{versaoVigente + 1})
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* MODAL DE CONFIRMAÇÃO DE CIÊNCIA (DIRIGENTE - HML-C-006 / ETAPA 3)        */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {showCienciaConfirmModal && (
          <div className="fixed inset-0 z-60 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-lg p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2.5 rounded-2xl bg-amber-500/20 text-amber-500 border border-amber-500/30">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-900 dark:text-white">
                      {(filialPrestacaoDoMes?.governancaDirigente?.cienciaStatus === 'Ciência Concedida' || filialPrestacaoDoMes?.vistoDirigenteLocal) ? 'Atualizar Parecer / Ciência da Prestação' : 'Dar Ciência da Prestação'}
                    </h3>
                    <p className="text-xs text-slate-500">{currentFilial.name} • {selectedMonth}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowCienciaConfirmModal(false)} 
                  disabled={submittingGovernanca}
                  className="text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
                >
                  ✕ Fechar
                </button>
              </div>

              {/* Termo Canônico de Ciência Formal */}
              <div className="p-4 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-2xl space-y-2 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                <div className="flex items-center gap-2 font-bold text-amber-800 dark:text-amber-300">
                  <Info className="w-4 h-4 text-amber-600 flex-shrink-0" />
                  <span>Declaração de Ciência Institucional</span>
                </div>
                <p className="italic">
                  "Declaro, para os devidos fins institucionais e eclesiásticos, ter tomado conhecimento e conferido a prestação de contas mensal {isSedeFilial ? 'da Sede' : 'da congregação'} <strong>{currentFilial.name}</strong> referente à competência <strong>{selectedMonth}</strong>, que registra saldo anterior transportado de <strong>{formatCurrency(saldoInicialTransportado)}</strong>, entradas de <strong>{formatCurrency(totalReceitas)}</strong>, despesas de <strong>{formatCurrency(totalDespesas)}</strong>, resultado das movimentações de <strong>{formatCurrency(saldoMes)}</strong> e saldo final disponível de <strong>{formatCurrency(balancoSegregado.totalSaldo)}</strong>, com <strong>{filialDespesas.length}</strong> lançamento(s) de despesa devidamente comprovados, atestando a regularidade perante a Tesouraria {isSedeFilial ? 'Geral da Sede' : 'Local'} e concedendo Ciência Formal para prosseguimento da conferência e homologação {isSedeFilial ? 'institucional' : 'pela Sede'}."
                </p>
              </div>

              {/* Observações / Parecer do Pastor/Dirigente */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Parecer / Observações do Dirigente (Opcional)
                </label>
                <textarea
                  value={cienciaObservacao}
                  onChange={(e) => setCienciaObservacao(e.target.value)}
                  placeholder="Ex: Prestação conferida e aprovada sem ressalvas na reunião pastoral local."
                  rows={2}
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-2 focus:ring-amber-500 outline-none resize-none"
                />
              </div>

              {/* Assinatura Digital / Responsável */}
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs">
                <div>
                  <span className="text-[11px] text-slate-400 block">Responsável pela Ciência:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{currentUser.name || currentUser.email}</span>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  Dirigente Local
                </span>
              </div>

              {/* Botões de Ação */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCienciaConfirmModal(false)}
                  disabled={submittingGovernanca}
                  className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancelar
                </button>

                <button
                  type="button"
                  onClick={handleDarCienciaDirigente}
                  disabled={submittingGovernanca}
                  className="px-5 py-2 text-xs font-black bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-xl shadow-md transition cursor-pointer flex items-center gap-2 disabled:opacity-50"
                >
                  {submittingGovernanca ? (
                    <span>Registrando...</span>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{(filialPrestacaoDoMes?.governancaDirigente?.cienciaStatus === 'Ciência Concedida' || filialPrestacaoDoMes?.vistoDirigenteLocal) ? 'Salvar Alterações' : 'Confirmar e Dar Ciência'}</span>
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* MODAL DE DEVOLUÇÃO PARA CORREÇÃO (DIRIGENTE - HML-C-006 / ETAPA 3)        */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {showDevolucaoModal && (
          <div className="fixed inset-0 z-60 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-lg p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2.5 rounded-2xl bg-rose-500/20 text-rose-500 border border-rose-500/30">
                    <RotateCcw className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-900 dark:text-white">
                      Devolver Prestação para Correção
                    </h3>
                    <p className="text-xs text-slate-500">{currentFilial.name} • {selectedMonth}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowDevolucaoModal(false)} 
                  disabled={submittingGovernanca}
                  className="text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
                >
                  ✕ Fechar
                </button>
              </div>

              {/* Aviso Institucional */}
              <div className="p-3.5 bg-rose-50/80 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-2xl space-y-1 text-xs text-rose-800 dark:text-rose-200">
                <div className="flex items-center gap-2 font-bold">
                  <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                  <span>Orientações para o Tesoureiro Local</span>
                </div>
                <p className="text-[11px] leading-relaxed">
                  A prestação retornará ao estado de pendência para que o Tesoureiro realize os ajustes apontados antes do novo fechamento.
                </p>
              </div>

              {/* Justificativa Obrigatória */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                  <span>Motivo / Instruções de Correção <span className="text-rose-500">*</span></span>
                  <span className="text-[10px] text-slate-400">Mínimo 8 caracteres</span>
                </label>
                <textarea
                  value={devolucaoMotivo}
                  onChange={(e) => setDevolucaoMotivo(e.target.value)}
                  placeholder="Ex: Regularizar o comprovante fiscal da despesa de manutenção do som antes do envio final à Sede."
                  rows={3}
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:ring-2 focus:ring-rose-500 outline-none resize-none"
                />
              </div>

              {/* Botões de Ação */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowDevolucaoModal(false)}
                  disabled={submittingGovernanca}
                  className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancelar
                </button>

                <button
                  type="button"
                  onClick={handleDevolverParaCorrecao}
                  disabled={submittingGovernanca || devolucaoMotivo.trim().length < 8}
                  className="px-5 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-xl shadow-md transition cursor-pointer flex items-center gap-2 disabled:opacity-50"
                >
                  {submittingGovernanca ? (
                    <span>Devolvendo...</span>
                  ) : (
                    <>
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Confirmar Devolução</span>
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* MODAL 5B: FECHAMENTO MENSAL FINANCEIRO DA SEDE (HML-SED / RITO 3 ETAPAS)  */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {activeModal === 'FECHAMENTO_SEDE' && (
          <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-4xl p-6 shadow-2xl space-y-5 max-h-[92vh] overflow-y-auto"
            >
              {/* Cabeçalho do Modal */}
              <div className="flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                <div className="flex items-center gap-3">
                  <div className="p-3 bg-indigo-600/10 text-indigo-600 dark:text-indigo-400 rounded-2xl">
                    <Landmark className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
                      Fechamento Financeiro da Sede
                      <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                        {selectedMonth}
                      </span>
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      AD Brás Paraíba — Igreja Sede do Campo | Fechamento Mensal Financeiro
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className={`text-xs px-3 py-1 rounded-full font-black border ${
                    fechamentoVigente?.statusFechamento === 'FECHADO'
                      ? 'bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border-blue-300'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                  }`}>
                    {fechamentoVigente ? getDescricaoStatusGovernancaSede(fechamentoVigente) : 'Em Elaboração'}
                  </span>
                  <button 
                    onClick={() => {
                      setActiveModal(null);
                      setFechamentoSedeErro(null);
                      setFechamentoSedeSucesso(null);
                    }}
                    className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Mensagens de Feedback */}
              {fechamentoSedeErro && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs rounded-xl flex items-center gap-2 font-bold">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{fechamentoSedeErro}</span>
                </div>
              )}

              {fechamentoSedeSucesso && (
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs rounded-xl flex items-center gap-2 font-bold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{fechamentoSedeSucesso}</span>
                </div>
              )}

              {/* Diretriz Canônica de Segregação (SSOT) */}
              <div className="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60 text-xs text-indigo-950 dark:text-indigo-200 flex items-start gap-3">
                <Info className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-bold">Diretriz de Segregação Institucional da Sede (SSOT):</div>
                  <p className="text-[11px] leading-relaxed text-indigo-900/80 dark:text-indigo-300/80">
                    A Sede/Matriz possui atividade financeira própria (entradas e despesas locais) e responde pela custódia geral das contas bancárias e do caixa físico central. Os repasses institucionais recebidos das congregações aumentam a disponibilidade de recursos da Sede, mas não constituem receita própria da Sede e são neutralizados no Demonstrativo Consolidado do Campo (REP-009).
                  </p>
                </div>
              </div>

              {/* KPIs de Resumo Financeiro da Competência */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700/60">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Saldo Anterior (M-1)</span>
                  <div className="text-base font-black text-slate-800 dark:text-slate-100 mt-1">
                    {formatCurrency(custodiaInicialTransportada.total)}
                  </div>
                  <span className="text-[9px] text-slate-500 dark:text-slate-400 block mt-0.5">
                    Caixa: {formatCurrency(custodiaInicialTransportada.caixa)} | Bancos: {formatCurrency(custodiaInicialTransportada.banco)}
                  </span>
                </div>

                <div className="p-3 bg-emerald-50/60 dark:bg-emerald-950/20 rounded-2xl border border-emerald-200 dark:border-emerald-800/50">
                  <span className="text-[10px] uppercase font-bold text-emerald-700 dark:text-emerald-400">Receitas Próprias (+)</span>
                  <div className="text-base font-black text-emerald-700 dark:text-emerald-400 mt-1">
                    {formatCurrency(totalReceitasPropriasSede)}
                  </div>
                  <span className="text-[9px] text-emerald-600/80 dark:text-emerald-400/80 block mt-0.5">
                    {receitasPropriasSede.length} lançamento(s) na Sede
                  </span>
                </div>

                <div className="p-3 bg-rose-50/60 dark:bg-rose-950/20 rounded-2xl border border-rose-200 dark:border-rose-800/50">
                  <span className="text-[10px] uppercase font-bold text-rose-700 dark:text-rose-400">Despesas Próprias (-)</span>
                  <div className="text-base font-black text-rose-700 dark:text-rose-400 mt-1">
                    {formatCurrency(totalDespesasPropriasSede)}
                  </div>
                  <span className="text-[9px] text-rose-600/80 dark:text-rose-400/80 block mt-0.5">
                    {filialDespesas.length} pagamento(s) na Sede
                  </span>
                </div>

                <div className="p-3 bg-indigo-50/60 dark:bg-indigo-950/20 rounded-2xl border border-indigo-200 dark:border-indigo-800/50">
                  <span className="text-[10px] uppercase font-bold text-indigo-700 dark:text-indigo-400">Saldo Final Disponível</span>
                  <div className="text-base font-black text-indigo-900 dark:text-indigo-300 mt-1">
                    {formatCurrency(balancoSegregado.totalSaldo)}
                  </div>
                  <span className="text-[9px] text-indigo-600/80 dark:text-indigo-400/80 block mt-0.5">
                    Caixa: {formatCurrency(balancoSegregado.caixaSaldo)} | Bancos: {formatCurrency(balancoSegregado.bancoSaldo)}
                  </span>
                </div>
              </div>

              {/* Detalhamento Financeiro Segregado */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                {/* Bloco 1: Atividade Financeira Própria */}
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-2.5">
                  <div className="font-bold text-slate-900 dark:text-white flex items-center justify-between">
                    <span>1. Atividade Financeira Própria da Sede</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                      Entradas & Custos Locais
                    </span>
                  </div>
                  <div className="space-y-1.5 text-slate-600 dark:text-slate-300 text-[11px]">
                    <div className="flex justify-between">
                      <span>Receitas Próprias (Templo Sede):</span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">{formatCurrency(totalReceitasPropriasSede)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Despesas Operacionais Próprias:</span>
                      <span className="font-bold text-rose-600 dark:text-rose-400">{formatCurrency(totalDespesasPropriasSede)}</span>
                    </div>
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-between font-bold text-slate-900 dark:text-white">
                      <span>Resultado Operacional Próprio:</span>
                      <span className={resultadoProprioSede >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                        {formatCurrency(resultadoProprioSede)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bloco 2: Repasses e Custódia Global */}
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-2.5">
                  <div className="font-bold text-slate-900 dark:text-white flex items-center justify-between">
                    <span>2. Repasses Recebidos & Custódia</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                      Disponibilidade Geral
                    </span>
                  </div>
                  <div className="space-y-1.5 text-slate-600 dark:text-slate-300 text-[11px]">
                    <div className="flex justify-between">
                      <span>Repasses das Congregações:</span>
                      <span className="font-bold text-indigo-600 dark:text-indigo-400">{formatCurrency(totalRepassesRecebidosSede)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Caixa Físico (Tesouraria Geral):</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">{formatCurrency(balancoSegregado.caixaSaldo)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Bancos / PIX / Aplicações:</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">{formatCurrency(balancoSegregado.bancoSaldo)}</span>
                    </div>
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-between font-bold text-slate-900 dark:text-white">
                      <span>Total de Recursos em Custódia:</span>
                      <span className="text-indigo-600 dark:text-indigo-400">{formatCurrency(balancoSegregado.totalSaldo)}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Fechamento Mensal Financeiro da Sede */}
              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Fechamento Mensal Financeiro da Sede
                </h3>

                {fechamentoVigente?.statusFechamento === 'FECHADO' ? (
                  <div className="p-4 rounded-2xl border bg-emerald-50/40 dark:bg-emerald-950/10 border-emerald-200 dark:border-emerald-800/40 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-emerald-500 text-white flex items-center justify-center font-bold text-sm">
                          <Check className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-2">
                            <span>Competência Fechada — Aguardando Homologação Institucional</span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 font-bold">
                              v{fechamentoVigente.versao}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            Fechamento executado em {fechamentoVigente.fechadoEm ? new Date(fechamentoVigente.fechadoEm).toLocaleString('pt-BR') : '—'} por {fechamentoVigente.fechadoPor}.
                          </div>
                        </div>
                      </div>

                      <div className="text-[10px] font-mono text-slate-500 bg-white dark:bg-slate-900 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 self-start sm:self-auto">
                        Hash: {fechamentoVigente.hashIntegridade?.slice(0, 12)}...
                      </div>
                    </div>

                    <div className="p-3 bg-white/70 dark:bg-slate-900/70 border border-emerald-200 dark:border-emerald-800/40 rounded-xl text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2.5">
                      <Lock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <p className="text-[11px] leading-relaxed">
                        A competência está formalmente fechada e protegida no SSOT contra inclusões, edições ou exclusões de lançamentos ordinários. O fluxo institucional de homologação será processado em etapa posterior.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-2xl border bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-black text-slate-900 dark:text-white">
                          Conclusão do Fechamento Financeiro da Competência
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Gera o snapshot canônico e hash criptográfico dos saldos da Sede, travando a competência no SSOT.
                        </div>
                      </div>

                      <button
                        onClick={handleExecutarFechamentoSede}
                        disabled={loadingFechamentoSede}
                        className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-md transition disabled:opacity-50 flex items-center gap-2 cursor-pointer self-start sm:self-auto shrink-0"
                      >
                        {loadingFechamentoSede ? 'Executando Fechamento...' : 'Fechar Competência da Sede'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Botões de Ação e Emissão de Relatórios */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleImprimirREP016}
                    className="px-3.5 py-2 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Imprimir Movimentação Própria (REP-016)</span>
                  </button>
                  <button
                    onClick={handleImprimirREP008}
                    className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Livro Caixa da Sede (REP-008)</span>
                  </button>
                </div>

                <button
                  onClick={() => {
                    setActiveModal(null);
                    setFechamentoSedeErro(null);
                    setFechamentoSedeSucesso(null);
                  }}
                  className="px-5 py-2 bg-slate-800 hover:bg-slate-900 text-white dark:bg-slate-700 dark:hover:bg-slate-600 rounded-xl text-xs font-bold transition cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* MODAL 6: CUIDAR DA IGREJA (PATRIMÔNIO SIMPLIFICADO C06)                   */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {activeModal === 'PATRIMONIO' && (
          <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-xl p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
                  <Package className="w-5 h-5" />
                  <h3 className="text-base font-black text-slate-900 dark:text-white">{isSedeFilial ? 'Patrimônio da Sede' : 'Patrimônio da Congregação'}</h3>
                </div>
                <button onClick={() => setActiveModal(null)} className="text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer">
                  ✕ Fechar
                </button>
              </div>

              {/* Abas de Navegação (C06) */}
              {!isDirigente && (
                <div className="flex items-center gap-2 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-2xl">
                  <button
                    type="button"
                    onClick={() => setPatrimonioTab('LISTA')}
                    className={`flex-1 py-2 text-xs font-black rounded-xl transition ${
                      patrimonioTab === 'LISTA'
                        ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    📋 Bens Cadastrados ({filialPatrimonios.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPatrimonioTab('CADASTRO')}
                    className={`flex-1 py-2 text-xs font-black rounded-xl transition ${
                      patrimonioTab === 'CADASTRO'
                        ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    ➕ Cadastrar Novo Bem
                  </button>
                </div>
              )}

              {/* Formulário de Novo Bem */}
              {patrimonioTab === 'CADASTRO' && (
                <form onSubmit={handleSavePatrimonioRapido} className="space-y-4 pt-1">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Descrição do Bem</label>
                    <input 
                      type="text"
                      placeholder="Ex: Microfone Sem Fio Shure SM58"
                      value={patDescricao}
                      onChange={(e) => setPatDescricao(e.target.value)}
                      required
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Categoria</label>
                      <select
                        value={patCategoria}
                        onChange={(e) => setPatCategoria(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100"
                      >
                        <option value="Equipamentos de Som">Equipamentos de Som</option>
                        <option value="Instrumentos Musicais">Instrumentos Musicais</option>
                        <option value="Mobiliário e Assentos">Mobiliário e Assentos</option>
                        <option value="Climatização / Ar Condicionado">Climatização / Ar Condicionado</option>
                        <option value="Informática e Multimídia">Informática e Multimídia</option>
                        <option value="Eletrodomésticos">Eletrodomésticos</option>
                        <option value="Outros">Outros Bens</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Valor Estimado (R$)</label>
                      <input 
                        type="text"
                        placeholder="0,00"
                        value={patValor}
                        onChange={(e) => setPatValor(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Localização no Templo</label>
                      <input 
                        type="text"
                        placeholder="Ex: Púlpito / Nave Principal / Sala Pastoral"
                        value={patDepartamento}
                        onChange={(e) => setPatDepartamento(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Estado de Conservação</label>
                      <select
                        value={patEstadoConservacao}
                        onChange={(e) => setPatEstadoConservacao(e.target.value as EstadoConservacaoBem)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100"
                      >
                        <option value="Não avaliado">Não avaliado (Pendente de vistoria)</option>
                        <option value="Novo">Novo (Sem marcas de uso)</option>
                        <option value="Excelente">Excelente (Perfeito estado)</option>
                        <option value="Bom">Bom (Em bom estado / uso regular)</option>
                        <option value="Regular">Regular (Desgaste natural / funcional)</option>
                        <option value="Danificado">Danificado (Necessita reparo)</option>
                        <option value="Sucata">Sucata (Inservível / descarte)</option>
                      </select>
                    </div>
                  </div>

                  {/* C06b: Evidência Fotográfica do Bem */}
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl space-y-2">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      Fotografia do Bem / Evidência Visual (Opcional)
                    </label>

                    <input 
                      type="file" 
                      ref={patFileInputRef}
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          setPatFile(file);
                          setPatFotoPreview(URL.createObjectURL(file));
                        }
                      }}
                    />

                    <input 
                      type="file" 
                      ref={patCameraInputRef}
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          setPatFile(file);
                          setPatFotoPreview(URL.createObjectURL(file));
                        }
                      }}
                    />

                    {patFotoPreview ? (
                      <div className="relative inline-block">
                        <img 
                          src={patFotoPreview} 
                          alt="Prévia do Bem" 
                          referrerPolicy="no-referrer"
                          className="w-24 h-24 object-cover rounded-xl border border-slate-300 dark:border-slate-600 shadow-xs" 
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setPatFile(null);
                            setPatFotoPreview(null);
                          }}
                          className="absolute -top-1.5 -right-1.5 bg-rose-600 text-white rounded-full w-5 h-5 text-xs flex items-center justify-center cursor-pointer shadow-xs"
                        >
                          ✕
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => patFileInputRef.current?.click()}
                          className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 flex items-center gap-1.5 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5 text-indigo-500" />
                          <span>Enviar Foto</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => patCameraInputRef.current?.click()}
                          className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 flex items-center gap-1.5 cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5 text-emerald-500" />
                          <span>Tirar Foto</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setPatrimonioTab('LISTA')}
                      className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-xl shadow-md cursor-pointer"
                    >
                      Salvar Bem Patrimonial
                    </button>
                  </div>
                </form>
              )}

              {/* Listagem de Bens Cadastrados */}
              {patrimonioTab === 'LISTA' && (
                <div className="space-y-3">
                  {/* Barra de Busca e Emissão de Relatório */}
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input 
                        type="text"
                        placeholder="Buscar por descrição, tombamento ou local..."
                        value={patrimonioSearch}
                        onChange={(e) => setPatrimonioSearch(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleImprimirPatrimonio}
                      className="px-3 py-2 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                      title="Imprimir Relatório A4 Oficial de Patrimônio"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Imprimir PDF</span>
                    </button>
                  </div>

                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {(() => {
                      const filtered = filialPatrimonios.filter(bem => {
                        if (!patrimonioSearch.trim()) return true;
                        const term = patrimonioSearch.toLowerCase();
                        return (
                          (bem.descricao && bem.descricao.toLowerCase().includes(term)) ||
                          (bem.tombamento && bem.tombamento.toLowerCase().includes(term)) ||
                          (bem.codigoPatrimonial && bem.codigoPatrimonial.toLowerCase().includes(term)) ||
                          (bem.departamento && bem.departamento.toLowerCase().includes(term)) ||
                          (bem.categoria && bem.categoria.toLowerCase().includes(term))
                        );
                      });

                      if (filtered.length === 0) {
                        return (
                          <div className="p-6 text-center text-slate-400 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700">
                            <Package className="w-8 h-8 mx-auto mb-1.5 text-slate-400" />
                            <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                              {patrimonioSearch ? 'Nenhum bem encontrado com o filtro aplicado.' : (isSedeFilial ? 'Nenhum bem cadastrado ainda na Sede.' : 'Nenhum bem cadastrado ainda nesta congregação.')}
                            </p>
                            <span className="text-[11px] text-slate-500">Clique na aba "Cadastrar Novo Bem" acima para cadastrar instrumentos e equipamentos.</span>
                          </div>
                        );
                      }

                      return filtered.map(bem => (
                        <div 
                          key={bem.id}
                          className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3 hover:border-amber-400 dark:hover:border-amber-600 transition"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {bem.fotoUrl ? (
                              <img 
                                src={bem.fotoUrl} 
                                alt={bem.descricao} 
                                referrerPolicy="no-referrer"
                                className="w-10 h-10 object-cover rounded-xl border border-slate-200 dark:border-slate-700 shrink-0" 
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                                <Package className="w-5 h-5" />
                              </div>
                            )}

                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">{bem.descricao}</h4>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 shrink-0">
                                  {bem.categoria}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                                Tombamento: <span className="font-mono font-bold text-indigo-900 dark:text-indigo-300">{bem.tombamento || bem.codigoPatrimonial || 'S/N'}</span> • Local: {bem.departamento || 'Templo'} • Estado: <span className="font-semibold">{bem.estadoConservacao || 'Não avaliado'}</span>
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <div className="text-xs font-black text-slate-800 dark:text-slate-200 text-right">
                              {formatCurrency(bem.valorAquisicao || 0)}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleOpenPatrimonioModal(bem)}
                              className="p-1.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 cursor-pointer"
                              title="Ver ficha de tombamento e detalhes"
                            >
                              <Eye className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setViewingEtiquetaPatrimonio(bem)}
                              className="px-2 py-1 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 dark:hover:bg-amber-900/80 text-amber-800 dark:text-amber-300 rounded-lg text-[11px] font-bold border border-amber-200 dark:border-amber-700/60 cursor-pointer flex items-center gap-1"
                              title="Visualizar e imprimir etiqueta física de tombamento com QR Code"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Etiqueta</span>
                            </button>
                          </div>
                        </div>
                      ));
                    })()}
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* MODAL 6B: DETALHE DO BEM / TOMBAMENTO & EVIDÊNCIA FOTOGRÁFICA (C06b)       */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {selectedPatrimonioModal && (
          <div className="fixed inset-0 z-60 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-md p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
                  <Package className="w-5 h-5" />
                  <h3 className="text-base font-black text-slate-900 dark:text-white">Ficha de Tombamento</h3>
                </div>
                <button onClick={() => setSelectedPatrimonioModal(null)} className="text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer">
                  ✕ Fechar
                </button>
              </div>

              {/* Foto ou Placeholder com ciclo completo de anexação */}
              <div className="space-y-3">
                <input 
                  type="file" 
                  ref={appendFotoInputRef}
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleAppendFotoPatrimonio(file);
                    e.target.value = '';
                  }}
                />
                <input 
                  type="file" 
                  ref={appendCameraInputRef}
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleAppendFotoPatrimonio(file);
                    e.target.value = '';
                  }}
                />

                {isLoadingModalFotos ? (
                  <div className="w-full h-52 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex flex-col items-center justify-center border border-dashed border-slate-300 dark:border-slate-700 animate-pulse space-y-2">
                    <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Carregando evidência fotográfica privada...</span>
                  </div>
                ) : modalFotos.length > 0 && activeFoto?.fotoUrl ? (
                  <div className="space-y-2.5">
                    {/* Contêiner da Fotografia com visualização não cortada e clique para ampliar */}
                    <div 
                      onClick={() => setIsEnlargedViewerOpen(true)}
                      className="w-full h-56 sm:h-60 bg-slate-950/5 dark:bg-black/40 rounded-2xl border border-slate-200 dark:border-slate-700 relative overflow-hidden group flex items-center justify-center select-none cursor-pointer"
                      title="Clique para ampliar fotografia em tela cheia"
                    >
                      <img 
                        src={activeFoto.fotoUrl} 
                        alt={selectedPatrimonioModal.descricao} 
                        referrerPolicy="no-referrer"
                        onError={() => handleImageError(safeActiveFotoIndex)}
                        className="max-w-full max-h-full object-contain p-1 transition group-hover:scale-[1.02]"
                      />

                      {/* Indicador Foto X de Y */}
                      {modalFotos.length > 1 && (
                        <div className="absolute top-2.5 left-2.5 px-2.5 py-1 bg-slate-900/80 text-white rounded-lg text-[10px] font-extrabold backdrop-blur-xs shadow-xs pointer-events-none">
                          Foto {safeActiveFotoIndex + 1} de {modalFotos.length}
                        </div>
                      )}

                      {/* Botão / Overlay de Ampliar */}
                      <div className="absolute bottom-2.5 right-2.5 px-2.5 py-1 bg-slate-900/80 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 backdrop-blur-xs shadow-xs pointer-events-none group-hover:bg-indigo-600 transition">
                        <ZoomIn className="w-3 h-3" />
                        <span>Ampliar</span>
                      </div>

                      {/* Navegação Rápida Anterior / Próxima na Imagem Principal */}
                      {modalFotos.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveFotoIndex(prev => prev > 0 ? prev - 1 : modalFotos.length - 1);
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
                              setActiveFotoIndex(prev => prev < modalFotos.length - 1 ? prev + 1 : 0);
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
                    {modalFotos.length > 1 && (
                      <div className="flex items-center gap-2 overflow-x-auto py-1 px-0.5 scrollbar-thin">
                        {modalFotos.map((f, idx) => (
                          <button
                            key={f.id || idx}
                            type="button"
                            onClick={() => setActiveFotoIndex(idx)}
                            className={`relative w-12 h-12 rounded-xl overflow-hidden shrink-0 border-2 transition cursor-pointer ${
                              idx === safeActiveFotoIndex 
                                ? 'border-indigo-600 ring-2 ring-indigo-400 dark:ring-indigo-500 scale-105' 
                                : 'border-slate-200 dark:border-slate-700 opacity-60 hover:opacity-100'
                            }`}
                            title={`Visualizar foto ${idx + 1} de ${modalFotos.length}`}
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

                    {modalFotosError && (
                      <div className="flex items-center justify-between p-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-700 dark:text-amber-300 font-bold">
                        <span>⚠️ {modalFotosError}</span>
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

                    {/* Linha de Status e Botões de Adicionar Mais */}
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-[11px] font-bold text-slate-500">
                        📷 {modalFotos.length > 1 ? `${modalFotos.length} fotos anexadas` : '1 foto anexada'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isUploadingPatrimonioFoto}
                          onClick={() => appendFotoInputRef.current?.click()}
                          className="px-2.5 py-1 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition disabled:opacity-50"
                          title="Anexar mais uma fotografia"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Adicionar outra</span>
                        </button>
                        <button
                          type="button"
                          disabled={isUploadingPatrimonioFoto}
                          onClick={() => appendCameraInputRef.current?.click()}
                          className="p-1 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 rounded-lg text-xs font-bold flex items-center cursor-pointer transition disabled:opacity-50"
                          title="Tirar outra foto com a câmera"
                        >
                          <Camera className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="w-full p-4 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex flex-col items-center justify-center border border-dashed border-slate-300 dark:border-slate-700 space-y-2">
                    <Camera className="w-8 h-8 text-slate-400" />
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Sem fotografia anexada</span>
                    {modalFotosError && (
                      <div className="flex items-center gap-1.5 text-[11px] text-amber-600 dark:text-amber-400 font-bold">
                        <span>⚠️ {modalFotosError}</span>
                        <button
                          type="button"
                          onClick={() => handleOpenPatrimonioModal(selectedPatrimonioModal)}
                          className="underline hover:text-amber-800 cursor-pointer"
                        >
                          Tentar novamente
                        </button>
                      </div>
                    )}
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={isUploadingPatrimonioFoto}
                        onClick={() => appendFotoInputRef.current?.click()}
                        className="px-3 py-1.5 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-xl text-xs font-bold text-indigo-600 dark:text-indigo-300 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Adicionar foto</span>
                      </button>
                      <button
                        type="button"
                        disabled={isUploadingPatrimonioFoto}
                        onClick={() => appendCameraInputRef.current?.click()}
                        className="px-3 py-1.5 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-xl text-xs font-bold text-emerald-600 dark:text-emerald-300 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>Tirar foto</span>
                      </button>
                    </div>
                  </div>
                )}
                {isUploadingPatrimonioFoto && (
                  <p className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 animate-pulse text-center">
                    Enviando e vinculando fotografia ao patrimônio...
                  </p>
                )}
              </div>

              {/* Informações de Tombamento */}
              <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                <div>
                  <h4 className="font-bold text-slate-900 dark:text-white text-sm">{selectedPatrimonioModal.descricao}</h4>
                  <span className="text-[11px] text-slate-500">{selectedPatrimonioModal.categoria}</span>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                  <div>
                    <span className="text-slate-500 block text-[11px]">Nº Tombamento:</span>
                    <strong className="font-mono text-indigo-700 dark:text-indigo-300">
                      {selectedPatrimonioModal.tombamento || selectedPatrimonioModal.codigoPatrimonial || 'S/N'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">Valor de Aquisição:</span>
                    <strong className="text-slate-800 dark:text-slate-200">
                      {formatCurrency(selectedPatrimonioModal.valorAquisicao || 0)}
                    </strong>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-slate-700 text-[11px]">
                  <div>
                    <span className="text-slate-500 block">Localização:</span>
                    <span>{selectedPatrimonioModal.departamento || 'Templo'}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Estado Físico:</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">{selectedPatrimonioModal.estadoConservacao || 'Não avaliado'}</span>
                    {selectedPatrimonioModal.dataUltimaAvaliacao && (
                      <span className="block text-[10px] text-slate-400 mt-0.5">
                        Vistoriado em {new Date(selectedPatrimonioModal.dataUltimaAvaliacao + 'T12:00:00').toLocaleDateString('pt-BR')} por {selectedPatrimonioModal.avaliadoPor || 'Responsável'}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* QR Code de Tombamento Digital SSOT */}
              <div className="p-3 bg-indigo-50/50 dark:bg-indigo-950/30 rounded-2xl border border-indigo-200/60 dark:border-indigo-800/40 flex items-center gap-3">
                <div id="modal-tombamento-digital-qr" className="p-1.5 bg-white rounded-xl shadow-xs border border-indigo-100 shrink-0">
                  <QRCodeSVG 
                    xmlns="http://www.w3.org/2000/svg"
                    value={`PATRIMONIO:${selectedPatrimonioModal.codigoPatrimonial || selectedPatrimonioModal.id}:${currentFilial.id}`}
                    size={52}
                    level="M"
                  />
                </div>
                <div className="text-xs">
                  <span className="font-bold text-indigo-900 dark:text-indigo-300 block">Tombamento Digital Rastreável</span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">
                    Código: <strong>{selectedPatrimonioModal.codigoPatrimonial || selectedPatrimonioModal.id}</strong> • Pronto para leitor óptico em vistorias do Conselho Fiscal.
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    const printWindow = window.open('', '_blank');
                    if (printWindow) {
                      const qrSvgEl = document.querySelector('#modal-tombamento-digital-qr svg');
                      const qrSvgHtml = qrSvgEl ? qrSvgEl.outerHTML : '';
                      printWindow.document.write(`
                        <html>
                          <head>
                            <title>Etiqueta Patrimonial - ${selectedPatrimonioModal.codigoPatrimonial || selectedPatrimonioModal.id}</title>
                            <style>
                              body { font-family: sans-serif; margin: 20px; text-align: center; }
                              .label { border: 2px solid #000; padding: 15px; border-radius: 8px; max-width: 280px; margin: 0 auto; }
                              .title { font-size: 11px; font-weight: bold; text-transform: uppercase; margin-bottom: 4px; }
                              .church { font-size: 9px; color: #555; margin-bottom: 8px; }
                              .qr-wrap { display: flex; justify-content: center; margin: 8px 0; }
                              .tombamento { font-size: 16px; font-weight: 900; font-family: monospace; margin: 8px 0; }
                              .desc { font-size: 11px; font-weight: bold; margin-bottom: 4px; }
                              .dep { font-size: 9px; color: #666; }
                            </style>
                          </head>
                          <body onload="window.print();window.close();">
                            <div class="label">
                              <div class="title">AD Brás Paraíba</div>
                              <div class="church">${currentFilial.name}</div>
                              ${qrSvgHtml ? `<div class="qr-wrap">${qrSvgHtml}</div>` : ''}
                              <div class="tombamento">TOMBO: ${selectedPatrimonioModal.codigoPatrimonial || selectedPatrimonioModal.id}</div>
                              <div class="desc">${selectedPatrimonioModal.descricao}</div>
                              <div class="dep">Depto: ${selectedPatrimonioModal.departamento || 'Geral'}</div>
                            </div>
                          </body>
                        </html>
                      `);
                      printWindow.document.close();
                    }
                  }}
                  className="w-1/2 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir Etiqueta</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedPatrimonioModal(null)}
                  className="w-1/2 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold rounded-xl text-xs cursor-pointer"
                >
                  Fechar Ficha
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* MODAL 6B-EXP: VISUALIZADOR AMPLIADO / LIGHTBOX DE FOTOS DO PATRIMÔNIO     */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {isEnlargedViewerOpen && selectedPatrimonioModal && activeFoto && (
          <div 
            className="fixed inset-0 z-80 bg-slate-950/95 backdrop-blur-md flex flex-col justify-between p-4 sm:p-6"
            onClick={() => setIsEnlargedViewerOpen(false)}
          >
            {/* Top Bar */}
            <div className="flex items-center justify-between text-white pb-3 border-b border-white/10 shrink-0" onClick={e => e.stopPropagation()}>
              <div className="flex items-center gap-2.5">
                <Package className="w-5 h-5 text-indigo-400 shrink-0" />
                <div className="min-w-0">
                  <h4 className="text-sm font-bold truncate max-w-xs sm:max-w-md text-white">{selectedPatrimonioModal.descricao}</h4>
                  <p className="text-[11px] text-slate-400 font-mono">
                    Tombamento: <strong className="text-white">{selectedPatrimonioModal.tombamento || selectedPatrimonioModal.codigoPatrimonial || 'S/N'}</strong> • {selectedPatrimonioModal.departamento || 'Templo'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                {modalFotos.length > 1 && (
                  <span className="text-xs font-extrabold px-3 py-1 bg-white/10 rounded-full text-slate-200">
                    Foto {safeActiveFotoIndex + 1} de {modalFotos.length}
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
              {modalFotos.length > 1 && (
                <button
                  type="button"
                  onClick={() => setActiveFotoIndex(prev => prev > 0 ? prev - 1 : modalFotos.length - 1)}
                  className="p-3 bg-black/60 hover:bg-black/90 text-white rounded-full transition cursor-pointer z-10 border border-white/20 ml-1 sm:ml-4 shadow-xl"
                  title="Foto anterior (←)"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
              )}

              <div className="flex-1 h-full flex items-center justify-center p-2 select-none overflow-hidden">
                <img 
                  src={activeFoto.fotoUrl} 
                  alt={selectedPatrimonioModal.descricao}
                  referrerPolicy="no-referrer"
                  onError={() => handleImageError(safeActiveFotoIndex)}
                  className="max-w-full max-h-[72vh] object-contain rounded-2xl shadow-2xl transition"
                />
              </div>

              {modalFotos.length > 1 && (
                <button
                  type="button"
                  onClick={() => setActiveFotoIndex(prev => prev < modalFotos.length - 1 ? prev + 1 : 0)}
                  className="p-3 bg-black/60 hover:bg-black/90 text-white rounded-full transition cursor-pointer z-10 border border-white/20 mr-1 sm:ml-4 shadow-xl"
                  title="Próxima foto (→)"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              )}
            </div>

            {/* Bottom Bar: Miniaturas e Ações */}
            <div className="shrink-0 pt-2 border-t border-white/10 flex flex-col items-center gap-2" onClick={e => e.stopPropagation()}>
              {modalFotos.length > 1 && (
                <div className="flex items-center justify-center gap-2 overflow-x-auto max-w-full py-1">
                  {modalFotos.map((f, idx) => (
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
                <span>{modalFotos.length > 1 ? 'Use as setas do teclado (← →) ou miniaturas para navegar' : 'Foto original em proporção real'}</span>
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

      {/* ========================================================================= */}
      {/* MODAL 6C: VISUALIZADOR & IMPRESSÃO DE ETIQUETA PATRIMONIAL               */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {viewingEtiquetaPatrimonio && (
          <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white dark:bg-slate-900 rounded-3xl p-6 w-full max-w-md shadow-2xl border border-amber-200 dark:border-amber-900/60 relative space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-400">
                    <QrCode className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">Etiqueta de Tombamento</h3>
                    <p className="text-[11px] text-slate-500">Padrão Oficial de Identificação Física</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingEtiquetaPatrimonio(null)}
                  className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl text-slate-400 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Cartão de Etiqueta Física (Estilo Etiqueta Aderente / QR Code) */}
              <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center text-center">
                <div className="text-[11px] font-black uppercase tracking-wider text-slate-900 dark:text-slate-100">
                  ADBRAS PARAÍBA
                </div>
                <div className="text-[10px] text-slate-500 font-semibold truncate max-w-[260px]">
                  {currentFilial.name}
                </div>
                
                <div id="modal-etiqueta-tombamento-qr" className="my-3 p-2 bg-white rounded-xl shadow-xs border border-slate-200 inline-block">
                  <QRCodeSVG 
                    xmlns="http://www.w3.org/2000/svg"
                    value={`PATRIMONIO:${viewingEtiquetaPatrimonio.codigoPatrimonial || viewingEtiquetaPatrimonio.id}:${currentFilial.id}`}
                    size={80}
                    level="M"
                  />
                </div>

                <div className="text-base font-black font-mono tracking-widest text-indigo-900 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/80 px-3 py-1 rounded-lg border border-indigo-200 dark:border-indigo-800">
                  {viewingEtiquetaPatrimonio.tombamento || viewingEtiquetaPatrimonio.codigoPatrimonial || viewingEtiquetaPatrimonio.id}
                </div>

                <div className="mt-2 text-xs font-bold text-slate-800 dark:text-slate-200 line-clamp-2 max-w-[280px]">
                  {viewingEtiquetaPatrimonio.descricao}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  Depto: <strong className="text-slate-700 dark:text-slate-300">{viewingEtiquetaPatrimonio.departamento || 'Geral'}</strong> • Categoria: {viewingEtiquetaPatrimonio.categoria}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    const code = viewingEtiquetaPatrimonio.tombamento || viewingEtiquetaPatrimonio.codigoPatrimonial || viewingEtiquetaPatrimonio.id;
                    navigator.clipboard.writeText(code);
                    showToast(`Código ${code} copiado para a área de transferência!`);
                  }}
                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar Tombo</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const printWindow = window.open('', '_blank');
                    const code = viewingEtiquetaPatrimonio.tombamento || viewingEtiquetaPatrimonio.codigoPatrimonial || viewingEtiquetaPatrimonio.id;
                    if (printWindow) {
                      const qrSvgEl = document.querySelector('#modal-etiqueta-tombamento-qr svg');
                      const qrSvgHtml = qrSvgEl ? qrSvgEl.outerHTML : '';
                      printWindow.document.write(`
                        <html>
                          <head>
                            <title>Etiqueta Patrimonial - ${code}</title>
                            <style>
                              body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 20px; text-align: center; background: #fff; }
                              .label { border: 2px solid #000; padding: 12px; border-radius: 8px; max-width: 260px; margin: 0 auto; }
                              .church-header { font-size: 11px; font-weight: 900; text-transform: uppercase; margin-bottom: 2px; }
                              .church-sub { font-size: 9px; color: #444; margin-bottom: 8px; }
                              .qr-wrap { display: flex; justify-content: center; margin: 8px 0; }
                              .tombamento { font-size: 15px; font-weight: 900; font-family: monospace; margin: 8px 0; letter-spacing: 1px; border: 1px dashed #444; padding: 4px; border-radius: 4px; }
                              .desc { font-size: 11px; font-weight: bold; margin-bottom: 4px; }
                              .meta { font-size: 9px; color: #555; }
                            </style>
                          </head>
                          <body onload="window.print();window.close();">
                            <div class="label">
                              <div class="church-header">ADBRAS PARAÍBA</div>
                              <div class="church-sub">${currentFilial.name}</div>
                              ${qrSvgHtml ? `<div class="qr-wrap">${qrSvgHtml}</div>` : ''}
                              <div class="tombamento">TOMBO: ${code}</div>
                              <div class="desc">${viewingEtiquetaPatrimonio.descricao}</div>
                              <div class="meta">Depto: ${viewingEtiquetaPatrimonio.departamento || 'Geral'} • Categoria: ${viewingEtiquetaPatrimonio.categoria}</div>
                            </div>
                          </body>
                        </html>
                      `);
                      printWindow.document.close();
                    }
                  }}
                  className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir Etiqueta</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* MODAL 8: REPASSE INSTITUCIONAL À SEDE (HML-C-003-R01)                     */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {activeModal === 'REPASSE' && (
          <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-xl p-6 shadow-2xl space-y-5"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
                  <Landmark className="w-5 h-5" />
                  <div>
                    <h3 className="text-base font-black text-slate-900 dark:text-white">
                      Repasse Institucional à Sede — {selectedMonth}
                    </h3>
                    <span className="text-[11px] text-slate-400">
                      Cálculo Preventivo & Amortização Regimental
                    </span>
                  </div>
                </div>
                <button onClick={() => setActiveModal(null)} className="text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer">
                  ✕ Fechar
                </button>
              </div>

              {!ledgerCreditoConfirmado && (
                <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs font-semibold">
                  Apuração indisponível: o ledger de créditos ainda não foi confirmado. Nenhum valor de quitação ou saldo credor deve ser utilizado.
                </div>
              )}
              {/* Quadro de Apuração Canônica */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Total de Receitas no Mês:</span>
                  <strong className="text-slate-800 dark:text-slate-200">{formatCurrency(repasseCalculo.totalReceitasBrutas)}</strong>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">(-) Receitas Isentas (Obras/Campanhas):</span>
                  <span className="text-slate-600 dark:text-slate-400">-{formatCurrency(repasseCalculo.totalReceitasIsentas)}</span>
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-slate-200/60 dark:border-slate-700/60 font-semibold">
                  <span className="text-slate-700 dark:text-slate-300">(=) Base Elegível de Repasse:</span>
                  <span className="text-indigo-600 dark:text-indigo-400">{formatCurrency(repasseCalculo.baseElegivelRepasse)}</span>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
                  <span className="text-slate-700 dark:text-slate-300">
                    Alíquota Regimental Vigente:
                  </span>
                  <span className="font-black text-slate-900 dark:text-white px-2 py-0.5 rounded-md bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600">
                    {repasseCalculo.aliquotaAplicada}%
                  </span>
                </div>

                {repasseCalculo.atoAutorizativo && (
                  <div className="text-[10px] text-amber-600 dark:text-amber-400 bg-amber-500/10 p-2 rounded-xl border border-amber-500/20">
                    <strong>Ato de Exceção:</strong> {repasseCalculo.atoAutorizativo} ({repasseCalculo.motivoIsencao})
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-700/60 border border-slate-200/60 dark:border-slate-600">
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">Repasse Constituído</span>
                    <span className="text-sm font-black text-slate-900 dark:text-white mt-0.5 block">
                      {ledgerCreditoConfirmado ? formatCurrency(repasseCalculo.repasseConstituido) : '—'}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-700/60 border border-slate-200/60 dark:border-slate-600">
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">Já Transferido</span>
                    <span className="text-sm font-black text-emerald-600 dark:text-emerald-400 mt-0.5 block">
                      {ledgerCreditoConfirmado ? formatCurrency(repasseCalculo.repasseJaPago) : '—'}
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/60 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-black uppercase text-indigo-700 dark:text-indigo-300 block">
                      Saldo Restante a Transferir
                    </span>
                    <span className="text-[10px] text-indigo-600/70 dark:text-indigo-300/70">
                      {!ledgerCreditoConfirmado ? 'Aguardando confirmação do ledger' : repasseCalculo.repasseConstituido <= 0.01 ? '— Nenhum repasse constituído neste mês' : repasseCalculo.repasseAPagar <= 0.01 ? '✓ Repasse integralmente liquidado — sem valor pendente nesta competência' : 'Valor pendente de liquidação'}
                    </span>
                  </div>
                  <span className={`text-base font-black ${repasseCalculo.repasseAPagar > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                    {ledgerCreditoConfirmado ? formatCurrency(repasseCalculo.repasseAPagar) : '—'}
                  </span>
                </div>

                {/* Regra de Competência do Repasse: Segregação de Meses Anteriores */}
                {pendenciasRepassesAnteriores.length > 0 && (
                  <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-2xl space-y-2 text-xs">
                    <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-bold">
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Pendência de Repasse de Competências Anteriores</span>
                    </div>
                    <p className="text-[11px] text-amber-700 dark:text-amber-300">
                      Existem repasses devidos de meses anteriores pendentes de liquidação. Por regra de competência financeira/gerencial, estes saldos pertencem aos seus respectivos meses e <strong>não alteram a base de receitas do mês atual ({selectedMonth})</strong>:
                    </p>
                    <div className="space-y-1.5 pt-1">
                      {pendenciasRepassesAnteriores.map(p => (
                        <div key={p.competencia} className="flex flex-col sm:flex-row sm:items-center justify-between bg-white dark:bg-slate-800 p-2.5 rounded-xl border border-amber-200 dark:border-amber-800 text-[11px] gap-2">
                          <div>
                            <span className="font-bold text-slate-800 dark:text-slate-200">Competência {p.competencia}:</span>
                            <span className="text-rose-600 font-black ml-1.5">Pendente: {formatCurrency(p.repasseAPagar)}</span>
                            <span className="text-slate-400 text-[10px] block mt-0.5">Total Constituído: {formatCurrency(p.repasseDevido)}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleExecutarRepassePendente(p)}
                            disabled={isSubmittingRepasse}
                            className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 active:scale-95 text-white font-bold text-[11px] transition-all shadow-sm flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Executar Repasse Pendente</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Seção Canônica HML-2026-CRED-049: Crédito de Repasse Disponível */}
              {creditosRepasseList.length > 0 && (
                <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <h4 className="text-xs font-black text-emerald-800 dark:text-emerald-200 uppercase tracking-wide">Crédito de Repasse Disponível</h4>
                    </div>
                    <span className="text-xs font-black text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/60 px-2.5 py-0.5 rounded-full">
                      Total: {formatCurrency(creditosRepasseList.reduce((acc, c) => acc + Number(c.saldo_disponivel || c.saldoDisponivel || 0), 0))}
                    </span>
                  </div>

                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300 leading-relaxed">
                    💡 <strong>Este consumo utiliza um crédito já pago antecipadamente. Não gera nova saída bancária.</strong>
                  </p>

                  <form onSubmit={handleConsumirCredito} className="space-y-3 pt-1 border-t border-emerald-200 dark:border-emerald-800/60">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Valor a Consumir (R$)
                        </label>
                        <div className="relative">
                          <input 
                            type="text"
                            placeholder="0,00"
                            value={consumoValorInput}
                            onChange={(e) => setConsumoValorInput(e.target.value)}
                            required
                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 text-xs font-black text-slate-900 dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const total = creditosRepasseList.reduce((acc, c) => acc + Number(c.saldo_disponivel || c.saldoDisponivel || 0), 0);
                              setConsumoValorInput(total.toFixed(2).replace('.', ','));
                            }}
                            className="absolute right-2 top-1.5 px-2 py-0.5 rounded-md bg-emerald-200 dark:bg-emerald-800 text-emerald-800 dark:text-emerald-200 text-[10px] font-bold cursor-pointer"
                          >
                            Usar Total
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Competência de Consumo (YYYY-MM)
                        </label>
                        <input 
                          type="text"
                          value={consumoCompetenciaInput}
                          onChange={(e) => setConsumoCompetenciaInput(e.target.value)}
                          required
                          placeholder="YYYY-MM"
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 text-xs font-bold text-slate-800 dark:text-slate-100"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="submit"
                        disabled={isConsumindoCredito}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-black text-xs transition-all shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {isConsumindoCredito ? 'Processando Consumo...' : 'Compensar com Crédito Disponível'}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* Formulário de Envio / Registro de Transferência */}
              {!ledgerCreditoConfirmado && (
                <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs font-semibold">
                  Transferência bloqueada: confirme a conexão e o ledger de créditos antes de calcular ou registrar o repasse.
                </div>
              )}
              <form onSubmit={handleSaveRepasseSede} className="space-y-4 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Valor a Transferir (R$)
                    </label>
                    <div className="relative">
                      <input 
                        type="text"
                        placeholder="0,00"
                        value={repasseValorInput}
                        onChange={(e) => setRepasseValorInput(e.target.value)}
                        required
                        disabled={!ledgerCreditoConfirmado}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-black text-slate-900 dark:text-white"
                      />
                      {repasseCalculo.repasseAPagar > 0 && (
                        <button
                          type="button"
                          onClick={() => setRepasseValorInput(repasseCalculo.repasseAPagar.toFixed(2).replace('.', ','))}
                          className="absolute right-2 top-1.5 px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold cursor-pointer"
                        >
                          Total Devido
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Forma de Transferência
                    </label>
                    <select
                      value={repasseForma}
                      onChange={(e: any) => setRepasseForma(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100"
                    >
                      <option value="PIX">PIX (Conta Oficial da Sede)</option>
                      <option value="Transferência Bancária">Transferência TED/TEF Bancária</option>
                      <option value="Depósito Bancário">Depósito em Espécie na Conta Sede</option>
                    </select>
                  </div>
                </div>

                {/* Seletor do Tipo de Lançamento: Repasse Corrente vs Adiantamento Futuro */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Tipo do Lançamento de Repasse
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setIsAdiantamentoRepasse(false)}
                      className={`p-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        !isAdiantamentoRepasse 
                          ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-500 text-indigo-700 dark:text-indigo-300 shadow-sm' 
                          : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>Repasse Corrente ({selectedMonth})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsAdiantamentoRepasse(true)}
                      className={`p-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        isAdiantamentoRepasse 
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-700 dark:text-emerald-300 shadow-sm' 
                          : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>Adiantamento Regimental (Crédito)</span>
                    </button>
                  </div>
                  {isAdiantamentoRepasse && (
                    <p className="mt-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/40 p-2 rounded-lg border border-emerald-200 dark:border-emerald-800/50">
                      💡 <strong>Adiantamento de Repasse:</strong> Registra uma saída financeira real e gera um crédito na conta corrente da congregação para amortização automática em competências futuras.
                    </p>
                  )}
                </div>

                {/* Seletor de Comprovante */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Comprovante da Transferência
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setRepasseModo('DIGITAL')}
                      className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                        repasseModo === 'DIGITAL' 
                          ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-500 text-indigo-700 dark:text-indigo-300' 
                          : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 text-slate-500'
                      }`}
                    >
                      <Paperclip className="w-3.5 h-3.5" />
                      <span>Anexo Digital (PDF/Foto)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRepasseModo('FISICO')}
                      className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                        repasseModo === 'FISICO' 
                          ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-500 text-amber-700 dark:text-amber-300' 
                          : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 text-slate-500'
                      }`}
                    >
                      <FileCheck className="w-3.5 h-3.5" />
                      <span>No Envelope Físico</span>
                    </button>
                  </div>

                  {repasseModo === 'DIGITAL' && (
                    <div className="mt-2.5 flex items-center gap-2">
                      <input 
                        type="file" 
                        ref={repFileInputRef}
                        accept="image/*,application/pdf"
                        onChange={(e) => setRepasseFile(e.target.files?.[0] || null)}
                        className="hidden"
                      />
                      <input 
                        type="file" 
                        ref={repCameraInputRef}
                        accept="image/*"
                        capture="environment"
                        onChange={(e) => setRepasseFile(e.target.files?.[0] || null)}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => repFileInputRef.current?.click()}
                        className="flex-1 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5 text-indigo-500" />
                        <span>{repasseFile ? repasseFile.name : 'Selecionar Arquivo'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => repCameraInputRef.current?.click()}
                        className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
                        title="Tirar foto com a câmera"
                      >
                        <Camera className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Foto</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={isSubmittingRepasse}
                    onClick={() => setActiveModal(null)}
                    className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer disabled:opacity-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingRepasse || !ledgerCreditoConfirmado || (!isAdiantamentoRepasse && repasseCalculo.repasseAPagar <= 0.01)}
                    className="px-5 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-md cursor-pointer flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {isSubmittingRepasse ? (
                      <>
                        <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Registrando Repasse...</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Registrar Pagamento de Repasse</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* MODAL 7: PRECISO DE AJUDA (SUPORTE COM A SEDE C07)                        */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {activeModal === 'AJUDA' && (
          <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-lg p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
                  <HelpCircle className="w-5 h-5" />
                  <h3 className="text-base font-black text-slate-900 dark:text-white">Preciso de Ajuda / Suporte da Sede</h3>
                </div>
                <button onClick={() => setActiveModal(null)} className="text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer">
                  ✕ Fechar
                </button>
              </div>

              {/* Abas de Navegação (C07) */}
              <div className="flex items-center gap-2 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-2xl">
                <button
                  type="button"
                  onClick={() => setAjudaTab('NOVA')}
                  className={`flex-1 py-2 text-xs font-black rounded-xl transition ${
                    ajudaTab === 'NOVA'
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  💬 Nova Dúvida / Chamado
                </button>
                <button
                  type="button"
                  onClick={() => setAjudaTab('LISTA')}
                  className={`flex-1 py-2 text-xs font-black rounded-xl transition ${
                    ajudaTab === 'LISTA'
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  📬 Minhas Mensagens ({chamadosList.length})
                </button>
              </div>

              {/* Formulário de Nova Dúvida */}
              {ajudaTab === 'NOVA' && (
                <form onSubmit={handleSendAjuda} className="space-y-4 pt-1">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Qual o assunto da sua dúvida?</label>
                    <select
                      value={ajudaAssunto}
                      onChange={(e) => setAjudaAssunto(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100"
                    >
                      <option value="Lançamento ou Despesa">Dúvida em Lançamento ou Despesa</option>
                      <option value="Comprovante e Notas Fiscais">Dúvida sobre Comprovantes / Notas</option>
                      <option value="Prestação de Contas Mensal">Dúvida na Prestação de Contas</option>
                      <option value="Patrimônio e Bens">Dúvida sobre Bens e Patrimônio</option>
                      <option value="Outro Assunto">Outro Assunto</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Descreva sua solicitação para a equipe da Sede</label>
                    <textarea 
                      rows={4}
                      placeholder="Escreva aqui sua mensagem..."
                      value={ajudaMensagem}
                      onChange={(e) => setAjudaMensagem(e.target.value)}
                      required
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setActiveModal(null)}
                      className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-md cursor-pointer flex items-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Enviar Solicitação</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Listagem de Mensagens Enviadas */}
              {ajudaTab === 'LISTA' && (
                <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                  {chamadosList.length === 0 ? (
                    <div className="p-6 text-center text-slate-400 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700">
                      <HelpCircle className="w-8 h-8 mx-auto mb-1.5 text-slate-400" />
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-300">Nenhum chamado aberto recentemente.</p>
                      <span className="text-[11px] text-slate-500">Se precisar de suporte, envie uma nova mensagem pela aba ao lado.</span>
                    </div>
                  ) : (
                    chamadosList.map(ch => (
                      <div 
                        key={ch.id}
                        className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black text-slate-900 dark:text-white">{ch.assunto}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            ch.status === 'RESPONDIDO' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' :
                            'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                          }`}>
                            {ch.status === 'RESPONDIDO' ? '✓ Respondido' : 'Enviado / Em Análise'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800/80 p-2 rounded-xl border border-slate-200/60 dark:border-slate-700/60">
                          {ch.mensagem}
                        </p>
                        {ch.resposta && (
                          <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs text-indigo-900 dark:text-indigo-200">
                            <strong>Resposta da Sede:</strong> {ch.resposta}
                          </div>
                        )}
                        <span className="text-[10px] text-slate-400 block text-right">
                          Enviado em {new Date(ch.data + 'T00:00:00').toLocaleDateString('pt-BR')}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* MODAL 9: EXTRATO FINANCEIRO COMPLETO (C03)                                 */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {activeModal === 'EXTRATO' && (
          <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-3xl p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  <div>
                    <h3 className="text-base font-black text-slate-900 dark:text-white">Extrato Financeiro Completo</h3>
                    <p className="text-xs text-slate-500">{currentFilial.name} — Todas as Movimentações</p>
                  </div>
                </div>
                <button onClick={() => setActiveModal(null)} className="text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer">
                  ✕ Fechar
                </button>
              </div>

              {/* Filtros, Busca e Ação de Impressão (R04-A) */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                <div className="sm:col-span-5">
                  <div className="relative">
                    <input 
                      type="text"
                      placeholder="Buscar por descrição, dizimista, fornecedor..."
                      value={extratoSearchTerm}
                      onChange={(e) => {
                        setExtratoSearchTerm(e.target.value);
                        setExtratoPage(1);
                      }}
                      className="w-full px-3 py-2 pl-8 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100"
                    />
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
                  </div>
                </div>

                <div className="sm:col-span-4">
                  <select
                    value={extratoTipoFiltro}
                    onChange={(e: any) => {
                      setExtratoTipoFiltro(e.target.value);
                      setExtratoPage(1);
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
                  >
                    <option value="TODOS">Todos os Lançamentos</option>
                    <option value="ENTRADA">Apenas Entradas (Receitas)</option>
                    <option value="SAIDA">Apenas Saídas (Despesas)</option>
                    <option value="DIZIMO">Apenas Dízimos</option>
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <button
                    type="button"
                    onClick={handleImprimirExtrato}
                    className="w-full px-3 py-2 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white rounded-xl text-xs font-black shadow-xs flex items-center justify-center gap-1.5 cursor-pointer transition"
                    title="Imprimir ou exportar PDF da visão atualmente filtrada"
                  >
                    <Printer className="w-3.5 h-3.5 shrink-0" />
                    <span className="whitespace-nowrap">Imprimir Extrato</span>
                  </button>
                </div>
              </div>

              {/* Tabela do Extrato */}
              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {(() => {
                  const filtered = extratoFiltradoCompleto;

                  if (filtered.length === 0) {
                    return (
                      <p className="text-xs text-slate-400 text-center py-8">
                        Nenhuma movimentação encontrada para os filtros selecionados.
                      </p>
                    );
                  }

                  const pageSize = 8;
                  const totalPages = Math.ceil(filtered.length / pageSize);
                  const paged = filtered.slice((extratoPage - 1) * pageSize, extratoPage * pageSize);

                  return (
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold text-slate-400 flex justify-between px-1">
                        <span>Exibindo {filtered.length} registro(s)</span>
                        <span>Página {extratoPage} de {totalPages || 1}</span>
                      </div>

                      {paged.map(m => {
                        const isPendente = solicitacoesPendentesIds.has(m.id);
                        const isNaoRetificavel = m.statusContabil === 'RETIFICADO' || m.statusContabil === 'ESTORNO_COMPENSATORIO';

                        return (
                          <div 
                            key={m.id}
                            className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs"
                          >
                            <div className="flex items-center gap-3">
                              <div className={`p-2 rounded-xl ${
                                m.tipo === 'ENTRADA' 
                                  ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400' 
                                  : 'bg-rose-100 dark:bg-rose-950 text-rose-600 dark:text-rose-400'
                              }`}>
                                {m.tipo === 'ENTRADA' ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                              </div>
                              <div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <h4 className="font-black text-slate-900 dark:text-white">{m.descricao}</h4>
                                  <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-white dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700">
                                    {m.categoria}
                                  </span>
                                  <BadgeStatusContabil 
                                    status={isPendente ? 'RETIFICACAO_SOLICITADA' : m.statusContabil} 
                                  />
                                </div>
                                <p className="text-[11px] text-slate-500 mt-0.5">
                                  {new Date(m.data + 'T00:00:00').toLocaleDateString('pt-BR')} • {m.formaPagamento}
                                  {m.dizimistaNome && ` • Membro: ${m.dizimistaNome}`}
                                </p>
                              </div>
                            </div>

                            <div className="flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto gap-1">
                              <span className={`text-sm font-black ${m.tipo === 'ENTRADA' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                                {m.tipo === 'ENTRADA' ? '+' : '-'}{formatCurrency(m.valor)}
                              </span>
                              {m.comprovanteEstado && (
                                <span className="block text-[10px] text-slate-400">
                                  {m.comprovanteEstado}
                                </span>
                              )}
                              
                              {/* REC-080: correção conjunta da receita PIX de R$ 187 e transferência compensatória. */}
                              {m.tipo === 'ENTRADA' &&
                                currentUser.role === 'TESOUREIRO' &&
                                currentUser.filialId === 'FILIAL_10' &&
                                currentFilial.id === 'FILIAL_10' &&
                                (m.rawItem as Receita)?.id === '70206378-166a-4b09-8ed4-5ff055587d1e' &&
                                selectedMonth === '2026-10' && (
                                  <button
                                    type="button"
                                    id="btn-rec080-corrigir-pix-187"
                                    onClick={() => setCorrigirReceitaPix187Open(true)}
                                    className="text-[10px] font-bold text-indigo-700 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                                    title="Corrigir classificação PIX e cancelar transferência compensatória na mesma transação"
                                  >
                                    <ShieldCheck className="w-3 h-3" />
                                    Corrigir PIX R$ 187,00 (REC-080)
                                  </button>
                                )}

                              {/* Retificação exclusiva da composição de custódia: não estorna nem altera o valor da receita. */}
                              {m.tipo === 'ENTRADA' &&
                                currentUser.role === 'TESOUREIRO' &&
                                currentUser.filialId !== 'SEDE' &&
                                currentUser.filialId === currentFilial.id &&
                                (m.rawItem as Receita)?.filialId === currentUser.filialId &&
                                (m.rawItem as Receita)?.data?.slice(0, 7) === selectedMonth &&
                                !isPendente &&
                                !isNaoRetificavel && (
                                  <button
                                    type="button"
                                    id={`btn-retificar-custodia-${m.id}`}
                                    onClick={() => setReceitaCustodiaSelecionada(m.rawItem as Receita)}
                                    className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                                    title="Corrigir somente a composição dinheiro/PIX; competência aberta validada pelo Supabase"
                                  >
                                    <Coins className="w-3 h-3" />
                                    Corrigir custódia
                                  </button>
                                )}

                              {/* REC-082: retificação auditada da composição de custódia de despesas efetivadas. */}
                              {m.tipo === 'SAIDA' &&
                                currentUser.role === 'TESOUREIRO' &&
                                currentUser.filialId !== 'SEDE' &&
                                currentUser.filialId === currentFilial.id &&
                                (m.rawItem as Despesa)?.filialId === currentUser.filialId &&
                                (m.rawItem as Despesa)?.data?.slice(0, 7) === selectedMonth &&
                                (m.rawItem as Despesa)?.status === 'Efetivado' &&
                                !(m.rawItem as Despesa)?.cancelado &&
                                !['RETIFICADO', 'ESTORNO_COMPENSATORIO'].includes(String((m.rawItem as Despesa)?.statusContabil || 'ATIVO')) &&
                                !String((m.rawItem as Despesa)?.categoria || '').toLowerCase().includes('repasse') &&
                                !String((m.rawItem as Despesa)?.descricao || '').toLowerCase().includes('adiantamento') &&
                                !isPendente &&
                                !isNaoRetificavel && (
                                  <button
                                    type="button"
                                    id={`btn-retificar-custodia-despesa-${m.id}`}
                                    onClick={() => setDespesaCustodiaSelecionada(m.rawItem as Despesa)}
                                    className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                                    title="Corrigir somente a composição dinheiro/PIX da despesa; valor total preservado e validação transacional no Supabase"
                                  >
                                    <Coins className="w-3 h-3" />
                                    Corrigir custódia
                                  </button>
                                )}

                              {/* Ação de Retificação contábil (HML-V14-FASE-C), sujeita à Sede */}
                              {!isNaoRetificavel && (
                                isPendente ? (
                                  <span className="text-[10px] font-extrabold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-md border border-amber-300 dark:border-amber-800">
                                    Em análise na Sede
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    id={`btn-solicitar-retificacao-${m.id}`}
                                    onClick={() => {
                                      setSolicitandoRetificacaoItem(m.rawItem);
                                      setSolicitandoRetificacaoTipo(m.tipo === 'ENTRADA' ? 'RECEITA' : 'DESPESA');
                                    }}
                                    className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                                  >
                                    Solicitar Retificação
                                  </button>
                                )
                              )}
                            </div>
                          </div>
                        );
                      })}

                      {totalPages > 1 && (
                        <div className="flex items-center justify-between pt-2">
                          <button
                            type="button"
                            disabled={extratoPage === 1}
                            onClick={() => setExtratoPage(p => Math.max(1, p - 1))}
                            className="px-3 py-1.5 text-xs font-bold text-slate-600 bg-slate-100 rounded-xl disabled:opacity-40 cursor-pointer"
                          >
                            ← Anterior
                          </button>
                          <span className="text-xs text-slate-400 font-bold">
                            {extratoPage} / {totalPages}
                          </span>
                          <button
                            type="button"
                            disabled={extratoPage >= totalPages}
                            onClick={() => setExtratoPage(p => Math.min(totalPages, p + 1))}
                            className="px-3 py-1.5 text-xs font-bold text-slate-600 bg-slate-100 rounded-xl disabled:opacity-40 cursor-pointer"
                          >
                            Próxima →
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="px-5 py-2 text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl cursor-pointer"
                >
                  Fechar Extrato
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 🔮 MODAL DE TENDÊNCIAS & CENÁRIOS PREDITIVOS (HML-C-007) */}
      <ModalTendenciasDirigente
        isOpen={modalTendenciasOpen}
        onClose={() => setModalTendenciasOpen(false)}
        projecao={projecaoIA}
        filialNome={currentFilial.name}
      />

      {/* 📝 MODAL DE SOLICITAÇÃO DE RETIFICAÇÃO / ESTORNO (HML-V14-FASE-C) */}
      {solicitandoRetificacaoItem && (
        <ModalSolicitarRetificacao
          lancamento={solicitandoRetificacaoItem}
          tipo={solicitandoRetificacaoTipo}
          currentUser={currentUser}
          onClose={() => setSolicitandoRetificacaoItem(null)}
          onSuccess={() => {
            setSolicitandoRetificacaoItem(null);
            carregarSolicitacoesRetificacao();
            showToast('Solicitação de retificação enviada com sucesso para homologação da Sede!', 'success');
          }}
        />
      )}

      {corrigirReceitaPix187Open && (
        <ModalCorrigirReceitaPix187
          receitaId="70206378-166a-4b09-8ed4-5ff055587d1e"
          movimentacaoId="cust_1793648978199_zoxje"
          onClose={() => setCorrigirReceitaPix187Open(false)}
          onSuccess={async () => {
            setCorrigirReceitaPix187Open(false);
            await carregarMovimentacoesCustodia();
            showToast('REC-080 concluído no Supabase: receita PIX corrigida, transferência compensatória cancelada e auditoria registrada.', 'success');
          }}
        />
      )}

      {/* Retificação auditada de custódia — o SSOT valida sessão, filial e competência aberta. */}
      {receitaCustodiaSelecionada && (
        <ModalRetificarCustodiaReceita
          lancamento={receitaCustodiaSelecionada}
          onClose={() => setReceitaCustodiaSelecionada(null)}
          onSuccess={() => {
            setReceitaCustodiaSelecionada(null);
            showToast('Composição de custódia retificada e auditada. O valor total da receita foi preservado.', 'success');
          }}
        />
      )}

      {/* REC-082: retificação atômica e auditada da custódia de despesas. */}
      {despesaCustodiaSelecionada && (
        <ModalRetificarCustodiaDespesa
          lancamento={despesaCustodiaSelecionada}
          onClose={() => setDespesaCustodiaSelecionada(null)}
          onSuccess={() => {
            setDespesaCustodiaSelecionada(null);
            showToast('Composição de custódia da despesa retificada e auditada. O valor total foi preservado.', 'success');
          }}
        />
      )}

      {/* 🏛️ PAINEL DE HOMOLOGAÇÃO DE RETIFICAÇÕES DA SEDE (HML-V14-FASE-C) */}
      <AnimatePresence>
        {activeModal === 'HOMOLOGACOES_RETIFICACAO' && (
          <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-4xl max-h-[90vh] shadow-2xl overflow-hidden flex flex-col"
            >
              {/* Header do Modal */}
              <div className="p-4 sm:p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/40">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                      Homologações Financeiras & Governança da Sede
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Análise e homologação de pedidos de retificação com estorno compensatório atômico
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Corpo com o Cockpit */}
              <div className="p-4 sm:p-6 overflow-y-auto flex-1">
                <PainelHomologacaoRetificacoes
                  currentUser={currentUser}
                  onRetificacaoProcessada={() => {
                    carregarSolicitacoesRetificacao();
                    showToast('Processamento financeiro de retificação concluído com sucesso!', 'success');
                  }}
                />
              </div>

              {/* Footer */}
              <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 flex justify-end">
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="px-5 py-2 text-xs font-bold bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl cursor-pointer transition"
                >
                  Fechar Painel
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 🔄 MODAL DE TRANSFERÊNCIA DE CUSTÓDIA INTERNA (FASE E) */}
      <ModalTransferenciaCustodia
        isOpen={activeModal === 'TRANSFERENCIA_CUSTODIA'}
        onClose={() => setActiveModal(null)}
        currentFilial={currentFilial}
        currentUser={currentUser}
        balancoSegregado={balancoSegregado}
        movimentacoes={filialCustodiaDoMes}
        onConfirmTransferencia={async (dados) => {
          try {
            let comprovanteUrl: string | undefined = undefined;
            let comprovanteNome: string | undefined = undefined;

            if (dados.comprovanteFile) {
              const uploadRes = await databaseService.uploadComprovante(dados.comprovanteFile, {
                filialId: currentFilial.id,
                modulo: 'transferencias'
              });
              comprovanteUrl = uploadRes.url;
              comprovanteNome = uploadRes.name;
            }

            await databaseService.addMovimentacaoCustodia({
              filialId: currentFilial.id,
              tipo: dados.tipo,
              origem: dados.origem,
              destino: dados.destino,
              valor: dados.valor,
              data: dados.data,
              finalidade: dados.finalidade,
              observacoes: dados.observacoes,
              comprovanteUrl,
              comprovanteNome,
              criadoPorId: currentUser.id,
              criadoPorNome: currentUser.name,
              criadoPorCargo: currentUser.role
            });
            await carregarMovimentacoesCustodia();
            showToast('Transferência de custódia registrada com sucesso!', 'success');
          } catch (err: any) {
            showToast('Erro ao registrar transferência de custódia: ' + (err.message || err), 'error');
          }
        }}
        onCancelTransferencia={async (id, motivo) => {
          try {
            await databaseService.cancelarMovimentacaoCustodia(id, motivo, currentUser.name, currentUser.role);
            await carregarMovimentacoesCustodia();
            showToast('Transferência de custódia estornada/cancelada com sucesso!', 'success');
          } catch (err: any) {
            showToast('Erro ao estornar transferência de custódia: ' + (err.message || err), 'error');
          }
        }}
      />

      {/* MODAL: TRANSFERÊNCIA EMERGENCIAL PARA A SEDE (HML-2026-074) */}
      <ModalTransferenciaEmergencial
        isOpen={activeModal === 'TRANSFERENCIA_EMERGENCIAL'}
        onClose={() => setActiveModal(null)}
        currentFilial={currentFilial}
        currentUser={currentUser}
        balancoSegregado={balancoSegregado}
        transferencias={transferenciasEmergenciais}
        onDeterminarTransferencia={async (dados) => {
          try {
            await databaseService.determinarTransferenciaEmergencial({
              filialId: dados.filialId,
              valor: dados.valor,
              finalidade: dados.finalidade,
              instrucoesSede: dados.instrucoesSede,
              determinadoPorId: currentUser.id,
              determinadoPorNome: currentUser.name,
              determinadoPorCargo: currentUser.role
            });
            await carregarTransferenciasEmergenciais();
            showToast('Ordem de transferência emergencial emitida com sucesso para a congregação!', 'success');
          } catch (err: any) {
            showToast('Erro ao emitir ordem: ' + (err.message || err), 'error');
            throw err;
          }
        }}
        onExecutarTransferencia={async (id, params) => {
          try {
            let comprovanteUrl: string | undefined = undefined;
            let comprovanteNome: string | undefined = undefined;
            let comprovantePath: string | undefined = undefined;

            if (params.comprovanteFile) {
              const uploadRes = await databaseService.uploadComprovante(params.comprovanteFile, {
                filialId: currentFilial.id,
                modulo: 'transferencias'
              });
              comprovanteUrl = uploadRes.url;
              comprovanteNome = uploadRes.name;
              comprovantePath = uploadRes.path;
            }

            const res = await databaseService.executarTransferenciaEmergencial(id, {
              usuarioId: currentUser.id,
              usuarioNome: currentUser.name,
              usuarioCargo: currentUser.role,
              origem: params.origem,
              saldoDisponivel: params.saldoDisponivel,
              comprovanteUrl,
              comprovanteNome,
              comprovantePath
            });

            await carregarTransferenciasEmergenciais();
            if (onAddDespesa) {
              await onAddDespesa(res.despesa);
            }
            showToast('Transferência executada e saldo baixado com sucesso!', 'success');
          } catch (err: any) {
            showToast('Erro ao executar transferência: ' + (err.message || err), 'error');
            throw err;
          }
        }}
        onConfirmarRecebimento={async (id, parecer) => {
          try {
            await databaseService.confirmarRecebimentoTransferenciaEmergencial(id, {
              usuarioId: currentUser.id,
              usuarioNome: currentUser.name,
              usuarioCargo: currentUser.role,
              usuarioRole: currentUser.role,
              usuarioFilialId: currentUser.filialId,
              parecer
            });
            await carregarTransferenciasEmergenciais();
            showToast('Recebimento do crédito confirmado na Sede com sucesso!', 'success');
          } catch (err: any) {
            showToast('Erro ao confirmar recebimento: ' + (err.message || err), 'error');
            throw err;
          }
        }}
        onCriarSolicitacao={async (dados) => {
          if (!dados) return;
          try {
            let comprovanteUrl: string | undefined = undefined;
            let comprovanteNome: string | undefined = undefined;
            let comprovantePath: string | undefined = undefined;

            if (dados?.comprovanteFile) {
              const uploadRes = await databaseService.uploadComprovante(dados.comprovanteFile, {
                filialId: currentFilial.id,
                modulo: 'transferencias'
              });
              comprovanteUrl = uploadRes.url;
              comprovanteNome = uploadRes.name;
              comprovantePath = uploadRes.path;
            }

            await databaseService.criarSolicitacaoTransferenciaEmergencial({
              filialId: currentFilial.id,
              valor: dados?.valor || 0,
              finalidade: dados?.finalidade || '',
              origem: dados?.origem || 'CAIXA_FISICO',
              solicitadoPorId: currentUser.id,
              solicitadoPorNome: currentUser.name,
              solicitadoPorCargo: currentUser.role,
              comprovanteUrl,
              comprovanteNome,
              comprovantePath,
              saldoDisponivel: dados?.saldoDisponivel
            });

            await carregarTransferenciasEmergenciais();
            showToast('Solicitação de transferência emergencial enviada à Sede com sucesso!', 'success');
          } catch (err: any) {
            showToast('Erro ao registrar solicitação emergencial: ' + (err.message || err), 'error');
            throw err;
          }
        }}
        onAprovarSolicitacao={async (id, parecer) => {
          try {
            await databaseService.aprovarSolicitacaoTransferenciaEmergencial(id, {
              usuarioId: currentUser.id,
              usuarioNome: currentUser.name,
              usuarioCargo: currentUser.role,
              usuarioRole: currentUser.role,
              usuarioFilialId: currentUser.filialId,
              parecer
            });
            await carregarTransferenciasEmergenciais();
            showToast('Solicitação emergencial APROVADA com sucesso!', 'success');
          } catch (err: any) {
            showToast('Erro ao aprovar solicitação: ' + (err.message || err), 'error');
            throw err;
          }
        }}
        onRecusarSolicitacao={async (id, motivo) => {
          try {
            await databaseService.recusarSolicitacaoTransferenciaEmergencial(id, {
              usuarioId: currentUser.id,
              usuarioNome: currentUser.name,
              usuarioCargo: currentUser.role,
              usuarioRole: currentUser.role,
              usuarioFilialId: currentUser.filialId,
              motivoRecusa: motivo
            });
            await carregarTransferenciasEmergenciais();
            showToast('Solicitação emergencial RECUSADA.', 'warning');
          } catch (err: any) {
            showToast('Erro ao recusar solicitação: ' + (err.message || err), 'error');
            throw err;
          }
        }}
        onEfetivarTransferencia={async (id, comprovanteFile) => {
          try {
            let comprovanteUrl: string | undefined = undefined;
            let comprovanteNome: string | undefined = undefined;
            let comprovantePath: string | undefined = undefined;

            if (comprovanteFile) {
              const uploadRes = await databaseService.uploadComprovante(comprovanteFile, {
                filialId: currentFilial.id,
                modulo: 'transferencias'
              });
              comprovanteUrl = uploadRes.url;
              comprovanteNome = uploadRes.name;
              comprovantePath = uploadRes.path;
            }

            const res = await databaseService.efetivarTransferenciaEmergencial(id, {
              usuarioId: currentUser.id,
              usuarioNome: currentUser.name,
              usuarioCargo: currentUser.role,
              comprovanteUrl,
              comprovanteNome,
              comprovantePath
            });

            await carregarTransferenciasEmergenciais();
            if (onAddDespesa) {
              // Notificar atualização de despesas
              await onAddDespesa(res.despesa);
            }
            showToast('Transferência emergencial EFETIVADA! Saldo baixado e registrado como Transferência Emergencial para Sede.', 'success');
          } catch (err: any) {
            showToast('Erro ao efetivar transferência emergencial: ' + (err.message || err), 'error');
            throw err;
          }
        }}
      />

      {/* ========================================================================= */}
      {/* MODAL: FECHAMENTO DE CULTO (HML-2026-051)                                */}
      {/* ========================================================================= */}
      <ModalFechamentoCulto
        isOpen={activeModal === 'FECHAMENTO_CULTO'}
        onClose={() => setActiveModal(null)}
        currentFilial={currentFilial}
        currentUser={currentUser}
        receitas={receitas}
        fechamentos={fechamentosCulto}
        competencia={selectedMonth}
        onSalvarFechamento={async (params) => {
          try {
            const isDirigente = currentUser.role === 'DIRIGENTE_LOCAL' || currentUser.role === 'PASTOR' || currentUser.role === 'ADMIN';
            const res = await databaseService.criarOuConferirFechamentoCulto({
              filialId: currentFilial.id,
              data: params.data,
              identificacaoCulto: params.identificacaoCulto,
              valorDinheiro: params.valorDinheiro,
              valorPix: params.valorPix,
              observacoes: params.observacoes,
              comprovanteFile: params.comprovanteFile,
              fechadoPorId: currentUser.id,
              fechadoPorNome: currentUser.name,
              fechadoPorCargo: currentUser.role,
              validadoImediatamente: isDirigente,
              validadoPorId: isDirigente ? currentUser.id : undefined,
              validadoPorNome: isDirigente ? currentUser.name : undefined,
              validadoPorCargo: isDirigente ? currentUser.role : undefined,
              receitasExistentesIds: params.receitasExistentesIds
            });

            await carregarFechamentosCulto();
            if (res.receitasCriadas && res.receitasCriadas.length > 0 && onAddReceita) {
              for (const r of res.receitasCriadas) {
                await onAddReceita(r);
              }
            }

            if (res.modo === 'CONFERENCIA') {
              showToast('Fechamento de Culto registrado como Espelho de Conferência!', 'success');
            } else {
              showToast(`Fechamento de Culto registrado! Arrecadação de ${res.fechamento.valorTotal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} lançada com sucesso.`, 'success');
            }
          } catch (err: any) {
            showToast('Erro ao realizar fechamento de culto: ' + (err.message || err), 'error');
            throw err;
          }
        }}
        onValidarFechamento={async (id) => {
          try {
            await databaseService.validarFechamentoCulto(id, {
              usuarioId: currentUser.id,
              usuarioNome: currentUser.name,
              usuarioCargo: currentUser.role
            });
            await carregarFechamentosCulto();
            showToast('Fechamento de Culto co-validado pelo Dirigente Local com sucesso!', 'success');
          } catch (err: any) {
            showToast('Erro ao validar fechamento: ' + (err.message || err), 'error');
            throw err;
          }
        }}
      />

      {/* ========================================================================= */}
      {/* MODAL: CONSOLIDAÇÃO DE REPASSES DAS CONGREGAÇÕES (HML-2026-079)          */}
      {/* ========================================================================= */}
      <ConsolidacaoRepassesModal
        isOpen={activeModal === 'CONSOLIDACAO_REPASSES'}
        onClose={() => setActiveModal(null)}
        competencia={selectedMonth}
        filiais={filiaisList || []}
        prestacoes={todasPrestacoes || []}
        receitas={receitas || []}
        despesas={despesas || []}
        contasPagar={contasPagar || []}
        currentUser={currentUser}
        onConfirmarRecebimento={async (params) => {
          try {
            const filialEncontrada = filiaisList.find(f => f.id === params.filialId);
            await databaseService.confirmarRecebimentoRepasseInstitucional({
              filialOrigemId: params.filialId,
              filialOrigemNome: filialEncontrada?.nome || params.filialId,
              mesReferencia: params.competencia,
              valor: params.valor,
              meio: params.contaDestino,
              usuarioId: currentUser.id,
              usuarioNome: currentUser.name,
              usuarioRole: currentUser.role,
              parecer: params.observacoes
            });
            await carregarRepassesSede();
            showToast('Recebimento de repasse confirmado com sucesso na custódia da Sede!', 'success');
          } catch (err: any) {
            showToast('Erro ao confirmar repasse: ' + (err.message || err), 'error');
            throw err;
          }
        }}
      />

      {/* ========================================================================= */}
      {/* MODAL: AUDITORIA / DETALHES DE PRESTAÇÃO DA CONGREGAÇÃO PELA SEDE       */}
      {/* ========================================================================= */}
      {selectedPrestacaoAuditoria && (
        <ModalDetalhesPrestacaoSede
          isOpen={!!selectedPrestacaoAuditoria}
          onClose={() => setSelectedPrestacaoAuditoria(null)}
          prestacao={selectedPrestacaoAuditoria}
          filial={filiaisList.find(f => f.id === selectedPrestacaoAuditoria.filialId) || currentFilial}
          competencia={selectedPrestacaoAuditoria.mesReferencia || selectedMonth}
          receitas={receitas || []}
          despesas={despesas || []}
          contasPagar={contasPagar || []}
          currentUser={currentUser}
        />
      )}

      {/* ========================================================================= */}
      {/* CONTAINERS DE IMPRESSÃO A4 ISOLADOS (REP-008 & PATRIMÔNIO)               */}
      {/* ========================================================================= */}
      <div className="hidden">
        {/* R03-B: Container do REP-008 (Prestação Mensal Oficial) */}
        <div id="relatorio-rep008-print-container">
          <PrestacaoContasReport
            filialName={currentFilial.name}
            filialCityState={`${currentFilial.city || 'João Pessoa'} - PB`}
            periodo={selectedMonth}
            homologacaoCode={filialPrestacaoDoMes?.protocolo || `#ST-${selectedMonth.replace('-', '')}-${currentFilial.id.slice(0, 4).toUpperCase()}-PROV`}
            saldoInicial={0}
            totalRec={totalReceitas}
            totalDesp={totalDespesas}
            saldoFinal={saldoMes}
            topDespesas={filialDespesas.slice(0, 5).map(d => ({
              id: d.id,
              descricao: d.descricao,
              fornecedor: d.fornecedor,
              categoria: d.categoria,
              valor: d.valor
            }))}
            tesoureiroLocal={currentFilial.tesoureiroLocal || currentUser.name || currentUser.email}
            dirigenteLocal={currentFilial.dirigenteLocal}
          />
        </div>

        {/* R03-D: Container do Inventário Patrimonial (C06b) */}
        <div id="relatorio-patrimonio-print-container">
          <PatrimonioReport
            items={filialPatrimonios.map(p => ({
              id: p.id,
              codigoTombamento: p.tombamento || p.codigoPatrimonial || 'S/N',
              nomeBem: p.descricao,
              categoria: p.categoria,
              localizacao: p.departamento || 'Templo / Nave',
              estadoConservacao: p.estadoConservacao || 'Não avaliado',
              dataUltimaAvaliacao: p.dataUltimaAvaliacao,
              avaliadoPor: p.avaliadoPor,
              valorEstimado: p.valorAquisicao || 0,
              dataAquisicao: p.criadoEm ? new Date(p.criadoEm).toLocaleDateString('pt-BR') : undefined
            }))}
            filialName={currentFilial.name}
            filialCityState={`${currentFilial.city || 'João Pessoa'} - PB`}
            periodo={`Exercício ${selectedMonth.split('-')[0] || '2026'}`}
            tesoureiroLocal={currentFilial.tesoureiroLocal || currentUser.name || currentUser.email}
            dirigenteLocal={currentFilial.dirigenteLocal}
          />
        </div>

        {/* R04-A: Container do Extrato Analítico Filtrado (Padrão Bancário A4) */}
        <div id="relatorio-extrato-print-container">
          <ExtratoAnaliticoReport
            items={extratoFiltradoCompleto.map(m => ({
              id: m.id,
              tipo: m.tipo,
              data: m.data,
              categoria: m.categoria,
              descricao: m.descricao,
              formaPagamento: m.formaPagamento,
              favorecido: m.favorecido || m.dizimistaNome,
              valor: m.valor,
              statusContabil: m.statusContabil,
              status: m.rawItem?.status,
              subcategoria: m.rawItem?.subcategoria,
              cancelado: m.rawItem?.cancelado
            }))}
            filialName={currentFilial.name}
            filialCityState={`${currentFilial.city || 'João Pessoa'} - PB`}
            periodo={selectedMonth}
            filtroAplicado={extratoTipoFiltro}
            termoBusca={extratoSearchTerm}
            tesoureiroLocal={currentFilial.tesoureiroLocal || currentUser.name || currentUser.email}
            dirigenteLocal={currentFilial.dirigenteLocal}
            homologacaoCode={filialPrestacaoDoMes?.protocolo || `#EXT-${selectedMonth.replace('-', '')}-${currentFilial.id.slice(0, 4).toUpperCase()}`}
          />
        </div>

        {/* R05: Container de Impressão REP-016 (Movimentação Financeira Própria da Sede) */}
        <div id="relatorio-sede-proprio-print-container">
          <SedeFinanceiroReport
            periodo={selectedMonth}
            saldoInicial={custodiaInicialTransportada.total}
            custodiaInicial={{
              caixa: custodiaInicialTransportada.caixa,
              banco: custodiaInicialTransportada.banco
            }}
            receitasProprias={totalReceitasPropriasSede}
            despesasProprias={totalDespesasPropriasSede}
            repassesRecebidos={totalRepassesRecebidosSede}
            saldoFinal={balancoSegregado.totalSaldo}
            custodiaFinal={{
              caixa: balancoSegregado.caixaSaldo,
              banco: balancoSegregado.bancoSaldo
            }}
            statusGovernanca={fechamentoVigente?.statusGovernancaSede}
            fechamento={fechamentoVigente}
            topDespesas={filialDespesas.slice(0, 10).map(d => ({
              id: d.id,
              descricao: d.descricao,
              fornecedor: d.fornecedor,
              categoria: d.categoria,
              valor: d.valor
            }))}
            repassesItens={repassesInterunidadesSede.map(r => ({
              id: r.id,
              origem: r.descricao || 'Repasse de Congregação',
              valor: r.valor,
              data: r.data
            }))}
            tesoureiroGeral="Renato Santos"
            presidente="Pr. Marcos Oliveira"
            conselhoFiscal="Presb. Roberto Lima"
          />
        </div>
      </div>

    </div>
  );
}
