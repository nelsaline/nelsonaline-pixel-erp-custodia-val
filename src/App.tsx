import React, { useState, useEffect } from 'react';
import Header from './components/Header';
import Sidebar, { TabId } from './components/Sidebar';
import { CONFIG_INSTITUCIONAL } from './config/institucional';
import { syncService } from './services/SyncService';
import { motion, AnimatePresence } from 'motion/react';
import { 
  LayoutDashboard, 
  Home,
  Coins, 
  Plus, 
  FileSpreadsheet, 
  Menu as MenuIcon, 
  X as XIcon, 
  Search as SearchIcon, 
  ArrowUpRight, 
  ArrowDownRight, 
  Users, 
  Package, 
  CalendarClock, 
  RefreshCw, 
  TrendingUp, 
  Target, 
  ClipboardCheck, 
  History, 
  Database, 
  Smartphone,
  PiggyBank,
  Receipt,
  ShieldCheck,
  ShieldAlert,
  Wifi,
  WifiOff,
  BrainCircuit,
  Sparkles
} from 'lucide-react';
import DashboardSede from './components/DashboardSede';
import DashboardFilial from './components/DashboardFilial';
import ReceitasList from './components/ReceitasList';
import DespesasList from './components/DespesasList';
import ContasPagarList from './components/ContasPagarList';
import DizimistasList from './components/DizimistasList';
import RelatoriosList from './components/RelatoriosList';
import PendingSyncLogoutModal from './components/security/PendingSyncLogoutModal';
import PrestacoesList from './components/PrestacoesList';
import AuditoriaList from './components/AuditoriaList';
import SupabaseExport from './components/SupabaseExport';
import ConciliacaoBancaria from './components/ConciliacaoBancaria';
import FluxoCaixaProjetado from './components/FluxoCaixaProjetado';
import OrcamentoAnualView from './components/OrcamentoAnualView';
import ProjecaoPreditivaIA from './components/ProjecaoPreditivaIA';
import PWAManager from './components/PWAManager';
import ControleCaixaFisico from './components/ControleCaixaFisico';
import PatrimonioList from './components/PatrimonioList';
import TesourariaFacilPrototype from './components/TesourariaFacilPrototype';
import TesourariaFacil2, { ModalType } from './components/TesourariaFacil2';
import { can, canAccessFilialData, canAccessTab, Permission, resolveDefaultTab } from './lib/permissions';

import { 
  User, Filial, Receita, Despesa, ContaPagar, Dizimista, PrestacaoContas, AuditoriaLog, UserRole, OrcamentoAnual, TransacaoBancaria, Patrimonio, MeioFinanceiro, TransferenciaEmergencialSede, AberturaFinanceiraUnidade, TransferenciaCustodia, SessaoApuracaoCulto
} from './types';
import {
  sugerirMeioFinanceiro,
  calcularPosicaoFinanceiraSegregada,
  isCompetenciaFechada,
  validarDisponibilidadeCustodia,
  validarTransferenciaCustodia
} from './utils/financeiroSegregado';
import { getSituacaoPrestacao } from './utils/governanceUtils';
import { carregarFiliaisSanitizadas } from './lib/consolidacaoEngine';
import { 
  listUsers, listFiliais, initialReceitas, initialDespesas, initialContasPagar, 
  initialDizimistas, initialPrestacoes, initialAuditoriaLogs, initialOrcamentos, initialTransacoesBancarias, initialPatrimonios,
  initialDirigentesFiliais, initialAberturas
} from './mockData';
import { databaseService, subscribeToDatabaseChanges, notifySubscribers } from './lib/databaseService';
import Login from './components/Login';
import UsuariosManager from './components/UsuariosManager';
import { supabase, isSupabaseConfigured } from './lib/supabase';
import { sanitizeLocalUsersStorage } from './utils/sanitizeLocalUsers';
import ResetPassword from './components/ResetPassword';
import ChangePasswordModal from './components/ChangePasswordModal';
import ConfiguracoesInstitucional from './components/ConfiguracoesInstitucional';
import { ConfiguracaoInstitucional } from './config/institucional';
import { useCompetencia } from './context/CompetenciaContext';
import {
  readSafeStorage,
  writeSafeStorage,
  rawStorageGet,
  rawStorageSet,
  rawStorageRemove
} from './utils/safeStorage';

function lerEstadoFinanceiroInicial<T>(
  key: string,
  labFallback: T,
  onError: (msg: string) => void
): T {
  const res = readSafeStorage<T>(key);
  if (res.status === 'FOUND') {
    return res.data;
  }
  if (res.status === 'ERROR') {
    onError(res.message);
    return (Array.isArray(labFallback) ? [] : labFallback) as T;
  }
  const isProd = typeof import.meta !== 'undefined' && Boolean((import.meta as any).env?.PROD);
  if (isProd && Array.isArray(labFallback)) {
    return [] as unknown as T;
  }
  return labFallback;
}

export default function App() {
  const { sincronizarCompetenciaUnidade } = useCompetencia();
  // --- 1. Authentic State Initialization (persisted in localStorage e sessionStorage) ---
  const [portalMode, setPortalMode] = useState<'admin' | 'filial' | 'producao'>(() => {
    if (typeof window !== 'undefined') {
      const path = window.location.pathname.toLowerCase();
      if (path.startsWith('/filial') || path.startsWith('/congregacao') || window.location.search.includes('portal=filial')) {
        sessionStorage.setItem('st_portal_mode', 'filial');
        return 'filial';
      }
      const savedSessionMode = sessionStorage.getItem('st_portal_mode') as 'admin' | 'filial' | 'producao' | null;
      if (savedSessionMode === 'filial' || savedSessionMode === 'admin' || savedSessionMode === 'producao') {
        return savedSessionMode;
      }
    }
    return 'admin';
  });

  useEffect(() => {
    sanitizeLocalUsersStorage();
  }, []);

  useEffect(() => {
    sessionStorage.setItem('st_portal_mode', portalMode);
  }, [portalMode]);

  useEffect(() => {
    const handleUrlChange = () => {
      const path = window.location.pathname.toLowerCase();
      if (path.startsWith('/filial') || path.startsWith('/congregacao') || window.location.search.includes('portal=filial')) {
        setPortalMode('filial');
        sessionStorage.setItem('st_portal_mode', 'filial');
      }
    };

    window.addEventListener('popstate', handleUrlChange);
    return () => window.removeEventListener('popstate', handleUrlChange);
  }, []);

  const handlePortalModeChange = (mode: 'admin' | 'filial' | 'producao') => {
    setPortalMode(mode);
    sessionStorage.setItem('st_portal_mode', mode);
    if (typeof window !== 'undefined') {
      const targetPath = mode === 'filial' ? '/filial' : '/';
      window.history.pushState({}, '', targetPath);
    }
    if (mode === 'filial') {
      setActiveTab((currentUser ? resolveDefaultTab(currentUser) : 'tesouraria-facil') as TabId);
    } else if (mode === 'admin') {
      const nextTab: TabId = currentUser && !canAccessTab(currentUser, 'dashboard')
        ? (resolveDefaultTab(currentUser) as TabId)
        : 'dashboard';
      setActiveTab(nextTab);
    }
  };

  const [storageIntegrityError, setStorageIntegrityError] = useState<string | null>(null);

  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    const res = readSafeStorage<User>('st_current_user');
    return res.status === 'FOUND' ? res.data : null;
  });

  const [currentFilial, setCurrentFilial] = useState<Filial>(() => {
    const userRes = readSafeStorage<User>('st_current_user');
    if (userRes.status === 'FOUND' && userRes.data?.filialId && userRes.data.filialId !== 'SEDE') {
      const forced = listFiliais.find(f => f.id === userRes.data.filialId);
      if (forced) return forced;
    }
    const filialRes = readSafeStorage<Filial>('st_current_filial');
    if (filialRes.status === 'FOUND' && filialRes.data?.id) {
      const aligned = listFiliais.find(f => f.id === filialRes.data.id);
      if (aligned) return aligned;
    }
    return listFiliais[0];
  });

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = rawStorageGet('st_theme');
    if (saved.ok && saved.value === 'dark') return 'dark';
    return 'light';
  });

  const [activeTab, setActiveTab] = useState<TabId>(() => {
    const savedRes = rawStorageGet('st_active_tab');
    const saved = (savedRes.ok ? savedRes.value : null) as TabId;
    const userRes = readSafeStorage<User>('st_current_user');
    if (userRes.status === 'FOUND') {
      const u = userRes.data;
      if (saved && canAccessTab(u, saved)) {
        return saved;
      }
      return resolveDefaultTab(u) as TabId;
    }
    if (saved) return saved;

    if (typeof window !== 'undefined') {
      const path = window.location.pathname.toLowerCase();
      if (path.startsWith('/filial') || path.startsWith('/congregacao') || window.location.search.includes('portal=filial')) {
        return 'tesouraria-facil';
      }
      const savedSessionMode = sessionStorage.getItem('st_portal_mode');
      if (savedSessionMode === 'filial') return 'tesouraria-facil';
    }

    return 'dashboard';
  });

  const navigateTabSafe = (tab: TabId) => {
    if (currentUser && !canAccessTab(currentUser, tab)) {
      const fallback = resolveDefaultTab(currentUser) as TabId;
      setActiveTab(fallback);
      rawStorageSet('st_active_tab', fallback);
      return;
    }
    setActiveTab(tab);
    rawStorageSet('st_active_tab', tab);
  };

  useEffect(() => {
    if (currentUser) {
      if (currentUser.ativo === false) {
        setCurrentUser(null);
        rawStorageRemove('st_current_user');
        return;
      }
      if (currentUser.filialId !== 'SEDE' && currentFilial?.id !== currentUser.filialId) {
        const forced = listFiliais.find(f => f.id === currentUser.filialId);
        if (forced) {
          setCurrentFilial(forced);
          writeSafeStorage('st_current_filial', forced);
        }
      }
      if (!canAccessTab(currentUser, activeTab)) {
        const fallback = resolveDefaultTab(currentUser) as TabId;
        setActiveTab(fallback);
        rawStorageSet('st_active_tab', fallback);
      }
    }
  }, [currentUser, activeTab, currentFilial?.id]);

  const [isResettingPassword, setIsResettingPassword] = useState<boolean>(false);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState<boolean>(false);

  const [receitas, setReceitas] = useState<Receita[]>(() =>
    lerEstadoFinanceiroInicial<Receita[]>('st_receitas', initialReceitas, (msg) =>
      setStorageIntegrityError(prev => prev || msg)
    )
  );

  // Função centralizada para reconciliação de dados canônicos
  const reconciliarDespesasCanonicas = (listaBase: Despesa[]): Despesa[] => {
    return listaBase;
  };

  const [despesas, setDespesas] = useState<Despesa[]>(() => {
    const rawList = lerEstadoFinanceiroInicial<Despesa[]>('st_despesas', [...initialDespesas], (msg) =>
      setStorageIntegrityError(prev => prev || msg)
    );
    const list = reconciliarDespesasCanonicas(rawList);

    return list.map(d => {
      const isHistorical = Boolean((d.data && d.data < '2026-08-01') || d.id.startsWith('des_h') || d.id.startsWith('des_init_'));
      const hasAttachment = Boolean(d.comprovanteUrl || d.comprovantePath);
      const isFisico = d.comprovanteTipo === 'FISICO_ENVELOPE' || d.comprovanteEstado === 'FISICO';
      const isValidado = d.comprovanteEstado === 'VALIDADO' || (isHistorical && !d.motivoRecusa);
      const isEmConferencia = d.comprovanteEstado === 'EM_CONFERENCIA';
      const estado = isValidado
        ? 'VALIDADO'
        : isEmConferencia
          ? 'EM_CONFERENCIA'
          : isFisico
            ? 'FISICO'
            : hasAttachment
              ? 'DIGITAL'
              : 'AUSENTE';
      const tipo = isFisico
        ? 'FISICO_ENVELOPE'
        : (hasAttachment || isValidado)
          ? 'DIGITAL'
          : 'NENHUM';
      return { ...d, comprovanteEstado: estado, comprovanteTipo: tipo };
    });
  });

  const [contasPagar, setContasPagar] = useState<ContaPagar[]>(() => {
    const res = readSafeStorage<ContaPagar[]>('st_contas_pagar', Array.isArray);
    if (res.status === 'FOUND') return res.data;
    if (res.status === 'ERROR') {
      setStorageIntegrityError(prev => prev || res.message);
      return [];
    }
    return initialContasPagar;
  });

  const [dizimistas, setDizimistas] = useState<Dizimista[]>(() => {
    const res = readSafeStorage<Dizimista[]>('st_dizimistas', Array.isArray);
    if (res.status === 'FOUND') return res.data;
    if (res.status === 'ERROR') {
      setStorageIntegrityError(prev => prev || res.message);
      return [];
    }
    return initialDizimistas;
  });

  useEffect(() => {
    const res = writeSafeStorage('st_dizimistas', dizimistas);
    if (res.ok === false) {
      setStorageIntegrityError(res.message || 'Erro ao gravar st_dizimistas no armazenamento local.');
    }
  }, [dizimistas]);

  const [prestacoes, setPrestacoes] = useState<PrestacaoContas[]>(() =>
    lerEstadoFinanceiroInicial<PrestacaoContas[]>('st_prestacoes', initialPrestacoes, (msg) =>
      setStorageIntegrityError(prev => prev || msg)
    )
  );

  const [auditoriaLogs, setAuditoriaLogs] = useState<AuditoriaLog[]>(() => {
    const res = readSafeStorage<AuditoriaLog[]>('st_auditoria_logs', Array.isArray);
    if (res.status === 'FOUND') return res.data;
    if (res.status === 'ERROR') {
      setStorageIntegrityError(prev => prev || res.message);
      return [];
    }
    return initialAuditoriaLogs;
  });

  const [orcamentos, setOrcamentos] = useState<OrcamentoAnual[]>(() => {
    const res = readSafeStorage<OrcamentoAnual[]>('st_orcamentos_anual', Array.isArray);
    if (res.status === 'FOUND') return res.data;
    if (res.status === 'ERROR') {
      setStorageIntegrityError(prev => prev || res.message);
      return [];
    }
    return initialOrcamentos;
  });

  const [transacoesBancarias, setTransacoesBancarias] = useState<TransacaoBancaria[]>(() =>
    lerEstadoFinanceiroInicial<TransacaoBancaria[]>('st_transacoes_bancarias', initialTransacoesBancarias, (msg) =>
      setStorageIntegrityError(prev => prev || msg)
    )
  );

  const [patrimonios, setPatrimonios] = useState<Patrimonio[]>(() => {
    const res = readSafeStorage<Patrimonio[]>('st_patrimonios', Array.isArray);
    if (res.status === 'FOUND') return res.data;
    if (res.status === 'ERROR') {
      setStorageIntegrityError(prev => prev || res.message);
      return [];
    }
    return initialPatrimonios;
  });

  const [isHydratingPatrimonio, setIsHydratingPatrimonio] = useState<boolean>(false);
  const [isHydratingDizimistas, setIsHydratingDizimistas] = useState<boolean>(false);

  const [transferenciasEmergenciais, setTransferenciasEmergenciais] = useState<TransferenciaEmergencialSede[]>(() => {
    const res = readSafeStorage<TransferenciaEmergencialSede[]>('st_transferencias_emergenciais', Array.isArray);
    if (res.status === 'FOUND') return res.data;
    if (res.status === 'ERROR') {
      setStorageIntegrityError(prev => prev || res.message);
    }
    return [];
  });

  const [instConfig, setInstConfig] = useState<ConfiguracaoInstitucional>(() => {
    const res = readSafeStorage<ConfiguracaoInstitucional>('st_config_institucional');
    if (res.status === 'FOUND') return res.data;
    return CONFIG_INSTITUCIONAL;
  });

  const [filiaisList, setFiliaisList] = useState<Filial[]>(() => {
    const res = rawStorageGet('st_filiais');
    if (res.ok === false) {
      setStorageIntegrityError(res.message || 'Erro ao ler st_filiais.');
      return listFiliais;
    }
    return carregarFiliaisSanitizadas(res.value);
  });

  const [closedMonths, setClosedMonths] = useState<string[]>(() =>
    lerEstadoFinanceiroInicial<string[]>('st_closed_months', [], (msg) =>
      setStorageIntegrityError(prev => prev || msg)
    )
  );

  const [aberturas, setAberturas] = useState<AberturaFinanceiraUnidade[]>(() =>
    lerEstadoFinanceiroInicial<AberturaFinanceiraUnidade[]>('st_aberturas_unidade', initialAberturas, (msg) =>
      setStorageIntegrityError(prev => prev || msg)
    )
  );

  const [transferenciasCustodia, setTransferenciasCustodia] = useState<TransferenciaCustodia[]>(() =>
    lerEstadoFinanceiroInicial<TransferenciaCustodia[]>('st_transferencias_custodia', [], (msg) =>
      setStorageIntegrityError(prev => prev || msg)
    )
  );

  const [sessoesCulto, setSessoesCulto] = useState<SessaoApuracaoCulto[]>(() => {
    const res = readSafeStorage<SessaoApuracaoCulto[]>('st_sessoes_culto', Array.isArray);
    if (res.status === 'FOUND') return res.data;
    if (res.status === 'ERROR') {
      setStorageIntegrityError(prev => prev || res.message);
    }
    return [];
  });

  const [isHydratingAberturas, setIsHydratingAberturas] = useState<boolean>(false);

  const [isSimulatedOffline, setIsSimulatedOffline] = useState<boolean>(() => {
    const res = rawStorageGet('st_pwa_simulated_offline');
    return res.ok ? res.value === 'true' : false;
  });

  const [isPendingSyncLogoutModalOpen, setIsPendingSyncLogoutModalOpen] = useState(false);

  const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [swUpdateAvailable, setSwUpdateAvailable] = useState<boolean>(false);

  const isEffectiveOffline = isSimulatedOffline || !isOnline;
  const [isCloudSyncError, setIsCloudSyncError] = useState<boolean>(false);

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);
  const [isMobileLaunchOpen, setIsMobileLaunchOpen] = useState<boolean>(false);
  const [mobileMenuSearch, setMobileMenuSearch] = useState<string>('');
  const [crossPortalAlert, setCrossPortalAlert] = useState<string | null>(null);
  const [localModalTrigger, setLocalModalTrigger] = useState<ModalType>(null);

  // --- 2. Real-Time Database Synchronization Side-Effects ---
  useEffect(() => {
    if (!currentUser) return;

    const syncData = async () => {
      try {
        const usersDir = await databaseService.getUsers();
        const refreshedSelf = usersDir.find(u => u.id === currentUser.id);
        if (!refreshedSelf || refreshedSelf.ativo === false) {
          setCurrentUser(null);
          rawStorageRemove('st_current_user');
          return;
        }
        const r = await databaseService.getReceitas(currentUser);
        setReceitas(r);
        const d = await databaseService.getDespesas(currentUser);
        setDespesas(d);
        const cp = await databaseService.getContasPagar(currentUser);
        setContasPagar(cp);
        const diz = await databaseService.getDizimistas();
        setDizimistas(currentUser.filialId === 'SEDE' ? diz : diz.filter(x => x.filialId === currentUser.filialId));
        const pr = await databaseService.getPrestacoes(currentUser);
        setPrestacoes(pr);
        const logs = await databaseService.getAuditoriaLogs();
        setAuditoriaLogs(
          currentUser.filialId === 'SEDE'
            ? logs
            : logs.filter(l => !l.filial_id || l.filial_id === currentUser.filialId)
        );
        const o = await databaseService.getOrcamentos();
        setOrcamentos(currentUser.filialId === 'SEDE' ? o : o.filter(x => x.filialId === currentUser.filialId));
        const txs = await databaseService.getTransacoesBancarias();
        setTransacoesBancarias(txs);
        const pat = await databaseService.getPatrimonios(currentUser);
        setPatrimonios(pat);
        const abs = await databaseService.getAberturas();
        setAberturas(currentUser.filialId === 'SEDE' ? abs : abs.filter(x => x.filialId === currentUser.filialId));
        const effectiveFilialId = currentUser.filialId !== 'SEDE' ? currentUser.filialId : currentFilial.id;
        const closed = await databaseService.getPeriodosEncerrados(effectiveFilialId);
        setClosedMonths(closed);
        const trc = await databaseService.getTransferenciasCustodia();
        setTransferenciasCustodia(
          currentUser.filialId === 'SEDE' ? trc : trc.filter(x => x.filialId === currentUser.filialId)
        );
        const ses = await databaseService.getSessoesCulto();
        setSessoesCulto(
          currentUser.filialId === 'SEDE' ? ses : ses.filter(x => x.filialId === currentUser.filialId)
        );
        setIsCloudSyncError(false);
      } catch (err: any) {
        console.error('Erro crítico ao sincronizar dados (fail-closed):', err);
        setIsCloudSyncError(true);
        setStorageIntegrityError(err?.message || 'Erro de integridade no armazenamento local.');
      }
    };

    syncData();
    const unsubscribe = subscribeToDatabaseChanges(syncData);
    return () => unsubscribe();
  }, [currentUser?.id, currentUser?.role, currentUser?.filialId, currentFilial?.id]);

  // Master Log Helper
  const addAuditLog = async (actionDesc: string) => {
    if (!currentUser) return;
    const now = new Date();
    const newLog: Omit<AuditoriaLog, 'id'> = {
      usuario: currentUser.name,
      role: currentUser.role,
      data: now.toISOString().split('T')[0],
      hora: now.toLocaleTimeString('pt-BR'),
      ip: '127.0.0.1',
      acao: actionDesc,
    };
    await databaseService.addAuditoriaLog(newLog);
  };

  const handleLoginSuccess = (user: User, filial: Filial) => {
    const enforcedFilial =
      user.filialId !== 'SEDE'
        ? (listFiliais.find(f => f.id === user.filialId) || filial)
        : filial;
    setCurrentUser(user);
    setCurrentFilial(enforcedFilial);
    writeSafeStorage('st_current_user', user);
    writeSafeStorage('st_current_filial', enforcedFilial);
    const defaultTab = resolveDefaultTab(user) as TabId;
    setActiveTab(defaultTab);
    rawStorageSet('st_active_tab', defaultTab);
  };

  const executeLogout = async () => {
    setIsPendingSyncLogoutModalOpen(false);
    setCurrentUser(null);
    rawStorageRemove('st_current_user');
  };

  const handleLogout = async () => {
    await executeLogout();
  };

  const handleUserChange = async (newUser: User) => {
    setCurrentUser(newUser);
    const alignedFilial = listFiliais.find(f => f.id === newUser.filialId) || listFiliais[0];
    setCurrentFilial(alignedFilial);
    writeSafeStorage('st_current_user', newUser);
    writeSafeStorage('st_current_filial', alignedFilial);
    const safeTab = canAccessTab(newUser, activeTab) ? activeTab : (resolveDefaultTab(newUser) as TabId);
    setActiveTab(safeTab);
    rawStorageSet('st_active_tab', safeTab);
  };

  const handleFilialChange = (filialId: string) => {
    if (currentUser && currentUser.filialId !== 'SEDE' && filialId !== currentUser.filialId) {
      return;
    }
    const selected = filiaisList.find(f => f.id === filialId) || listFiliais.find(f => f.id === filialId);
    if (selected) {
      setCurrentFilial(selected);
      writeSafeStorage('st_current_filial', selected);
    }
  };

  const toggleTheme = () => {
    setTheme(prev => prev === 'light' ? 'dark' : 'light');
  };

  const assertCompetenciaAberta = async (filialId: string, dataOuMes: string, operacaoDesc: string) => {
    const mes = (dataOuMes || '').slice(0, 7);
    if (isCompetenciaFechada(mes, filialId, closedMonths, prestacoes)) {
      await addAuditLog(`[BLOQUEIO COMPETÊNCIA] Tentativa de ${operacaoDesc} bloqueada na competência fechada ${mes} (${filialId}).`);
      throw new Error(`Competência ${mes} já está encerrada/homologada pela Sede para esta congregação. Novos lançamentos ou alterações estão bloqueados.`);
    }
  };

  // REVENUES
  const handleAddReceita = async (newRec: any) => {
    if (!can(currentUser, Permission.LANCAR_RECEITA)) {
      throw new Error('Acesso negado: perfil atual não possui permissão para lançar receitas.');
    }
    const targetFilial = newRec.filialId || currentFilial.id;
    if (!canAccessFilialData(currentUser, targetFilial)) {
      throw new Error('Acesso negado: operação restrita à própria congregação.');
    }
    await assertCompetenciaAberta(targetFilial, newRec.data, 'lançar receita');
    await databaseService.addReceita(
      {
        ...newRec,
        filialId: targetFilial,
        criadoPor: currentUser?.name || 'Tesoureiro'
      },
      currentUser || undefined
    );
    await addAuditLog(`Lançou receita: ${newRec.categoria} - R$ ${Number(newRec.valor).toFixed(2)}`);
  };

  // EXPENSES
  const handleAddDespesa = async (newDesp: any) => {
    if (!can(currentUser, Permission.LANCAR_DESPESA)) {
      throw new Error('Acesso negado: perfil atual não possui permissão para lançar despesas.');
    }
    const targetFilial = newDesp.filialId || currentFilial.id;
    if (!canAccessFilialData(currentUser, targetFilial)) {
      throw new Error('Acesso negado: operação restrita à própria congregação.');
    }
    await assertCompetenciaAberta(targetFilial, newDesp.data, 'lançar despesa');
    const mes = (newDesp.data || '').slice(0, 7);
    const posicao = calcularPosicaoFinanceiraSegregada({
      filialId: targetFilial,
      mesReferencia: mes,
      receitas,
      despesas,
      aberturas,
      prestacoes,
      closedMonths,
      transferenciasInternas: transferenciasCustodia
    });
    const validacao = validarDisponibilidadeCustodia(
      newDesp.formaPagamento,
      Number(newDesp.valor),
      posicao,
      newDesp.meioFinanceiro
    );
    if (!validacao.permitido) {
      await addAuditLog(`[BLOQUEIO CUSTÓDIA] Despesa rejeitada (${newDesp.categoria} - R$ ${Number(newDesp.valor).toFixed(2)}): ${validacao.mensagem}`);
      throw new Error(validacao.mensagem);
    }
    const created = await databaseService.addDespesa(
      {
        ...newDesp,
        filialId: targetFilial,
        meioFinanceiro: validacao.meio,
        criadoPor: currentUser?.name || 'Tesoureiro'
      },
      currentUser || undefined
    );
    await addAuditLog(`Lançou despesa: ${newDesp.categoria} - R$ ${Number(newDesp.valor).toFixed(2)} (${validacao.meio})`);
    return created;
  };

  const handleAddTransferenciaCustodia = async (tr: Omit<TransferenciaCustodia, 'id' | 'criadoEm' | 'criadoPor'>) => {
    if (!can(currentUser, Permission.TRANSFERIR_CUSTODIA)) {
      throw new Error('Acesso negado: perfil atual não possui permissão para transferências de custódia.');
    }
    if (!canAccessFilialData(currentUser, tr.filialId)) {
      throw new Error('Acesso negado: transferência restrita à própria congregação.');
    }
    await assertCompetenciaAberta(tr.filialId, tr.data, 'transferência interna entre custódias');
    const mes = (tr.data || '').slice(0, 7);
    const posicao = calcularPosicaoFinanceiraSegregada({
      filialId: tr.filialId,
      mesReferencia: mes,
      receitas,
      despesas,
      aberturas,
      prestacoes,
      closedMonths,
      transferenciasInternas: transferenciasCustodia
    });
    const validacao = validarTransferenciaCustodia({
      origem: tr.origem,
      destino: tr.destino,
      valor: Number(tr.valor),
      posicao
    });
    if (!validacao.permitido) {
      await addAuditLog(`[BLOQUEIO CUSTÓDIA] Transferência interna rejeitada (${tr.origem} -> ${tr.destino} R$ ${Number(tr.valor).toFixed(2)}): ${validacao.mensagem}`);
      throw new Error(validacao.mensagem);
    }
    const created = await databaseService.addTransferenciaCustodia(
      {
        ...tr,
        criadoPor: currentUser?.name || 'Tesoureiro'
      },
      currentUser || undefined
    );
    await addAuditLog(`[TRANSFERÊNCIA CUSTÓDIA] ${tr.origem} -> ${tr.destino} | R$ ${Number(tr.valor).toFixed(2)} | ${tr.descricao}`);
    return created;
  };

  const handleAddSessaoCulto = async (sessao: Omit<SessaoApuracaoCulto, 'id' | 'criadoEm' | 'criadoPor'>) => {
    const reqPerm =
      sessao.proposito === 'GERAR'
        ? Permission.APURAR_CULTO_GERAR
        : Permission.APURAR_CULTO_CONFERIR;
    if (!can(currentUser, reqPerm)) {
      throw new Error('Acesso negado: perfil atual não possui permissão para esta modalidade de apuração de culto.');
    }
    if (!canAccessFilialData(currentUser, sessao.filialId)) {
      throw new Error('Acesso negado: apuração de culto restrita à própria congregação.');
    }
    await assertCompetenciaAberta(sessao.filialId, sessao.data, 'registrar fechamento de culto');
    const created = await databaseService.addSessaoCulto(
      {
        ...sessao,
        criadoPor: currentUser?.name || 'Tesoureiro'
      },
      currentUser || undefined
    );
    await addAuditLog(`[FECHAMENTO CULTO] ${sessao.proposito} • ${sessao.culto} (${sessao.data}) • Físico R$ ${sessao.valorFisico.toFixed(2)} / Banco R$ ${sessao.valorBanco.toFixed(2)}`);
    return created;
  };

  const handleRetificarReceita = async (id: string, motivo: string, substituicao?: Partial<Omit<Receita, 'id' | 'criadoEm'>>) => {
    if (!can(currentUser, Permission.RETIFICAR_RECEITA)) {
      throw new Error('Acesso negado: perfil atual não possui permissão para retificar receitas.');
    }
    const alvo = receitas.find(r => r.id === id);
    if (!alvo) throw new Error('Receita não encontrada para retificação.');
    if (!canAccessFilialData(currentUser, alvo.filialId)) {
      throw new Error('Acesso negado: retificação restrita à própria congregação.');
    }
    await assertCompetenciaAberta(alvo.filialId, alvo.data, 'retificar receita');
    if (substituicao?.data) {
      await assertCompetenciaAberta(alvo.filialId, substituicao.data, 'lançar receita retificadora');
    }
    return databaseService.retificarReceita(
      id,
      motivo,
      currentUser?.name || 'Tesoureiro',
      substituicao,
      currentUser || undefined
    );
  };

  const handleRetificarDespesa = async (id: string, motivo: string, substituicao?: Partial<Omit<Despesa, 'id' | 'criadoEm'>>) => {
    if (!can(currentUser, Permission.RETIFICAR_DESPESA)) {
      throw new Error('Acesso negado: perfil atual não possui permissão para retificar despesas.');
    }
    const alvo = despesas.find(d => d.id === id);
    if (!alvo) throw new Error('Despesa não encontrada para retificação.');
    if (!canAccessFilialData(currentUser, alvo.filialId)) {
      throw new Error('Acesso negado: retificação restrita à própria congregação.');
    }
    await assertCompetenciaAberta(alvo.filialId, alvo.data, 'retificar despesa');
    if (substituicao?.data) {
      await assertCompetenciaAberta(alvo.filialId, substituicao.data, 'lançar despesa retificadora');
    }
    if (substituicao && typeof substituicao.valor === 'number' && substituicao.valor > 0) {
      const dataNova = substituicao.data || alvo.data;
      const mes = dataNova.slice(0, 7);
      const despesasSemAlvo = despesas.filter(d => d.id !== alvo.id);
      const posicaoSemAlvo = calcularPosicaoFinanceiraSegregada({
        filialId: alvo.filialId,
        mesReferencia: mes,
        receitas,
        despesas: despesasSemAlvo,
        aberturas,
        prestacoes,
        closedMonths,
        transferenciasInternas: transferenciasCustodia
      });
      const validacao = validarDisponibilidadeCustodia(
        substituicao.formaPagamento || alvo.formaPagamento,
        substituicao.valor,
        posicaoSemAlvo,
        substituicao.meioFinanceiro || alvo.meioFinanceiro
      );
      if (!validacao.permitido) {
        throw new Error(validacao.mensagem);
      }
    }
    return databaseService.retificarDespesa(
      id,
      motivo,
      currentUser?.name || 'Tesoureiro',
      substituicao,
      currentUser || undefined
    );
  };

  const handleAddContaPagar = async (newConta: any) => {
    if (!can(currentUser, Permission.GERIR_CONTAS_PAGAR)) {
      throw new Error('Acesso negado: perfil atual não possui permissão para agendar contas a pagar.');
    }
    const targetFilial = newConta.filialId || currentFilial.id;
    if (!canAccessFilialData(currentUser, targetFilial)) {
      throw new Error('Acesso negado: operação restrita à própria congregação.');
    }
    await databaseService.addContaPagar({ ...newConta, filialId: targetFilial }, currentUser || undefined);
  };

  const handlePayConta = async (
    contaId: string,
    dataPagamento: string,
    formaPagamento: string = 'PIX',
    meioPagamento?: MeioFinanceiro
  ) => {
    if (!can(currentUser, Permission.GERIR_CONTAS_PAGAR)) {
      throw new Error('Acesso negado: perfil atual não possui permissão para baixar contas a pagar.');
    }
    const conta = contasPagar.find(c => c.id === contaId);
    if (!conta) {
      throw new Error('Conta a pagar não encontrada.');
    }
    if (!canAccessFilialData(currentUser, conta.filialId)) {
      throw new Error('Acesso negado: baixa de conta restrita à própria congregação.');
    }
    if (conta.situacao === 'Pago') {
      throw new Error('Esta conta a pagar já foi quitada anteriormente.');
    }

    await assertCompetenciaAberta(conta.filialId, dataPagamento, 'baixar conta a pagar');
    const mes = (dataPagamento || '').slice(0, 7);
    const formaFinal = formaPagamento || conta.formaPagamento || 'PIX';
    const meioSolicitado = meioPagamento || conta.meioPagamento || sugerirMeioFinanceiro(formaFinal);

    const posicao = calcularPosicaoFinanceiraSegregada({
      filialId: conta.filialId,
      mesReferencia: mes,
      receitas,
      despesas,
      aberturas,
      prestacoes,
      closedMonths,
      transferenciasInternas: transferenciasCustodia
    });

    const validacao = validarDisponibilidadeCustodia(formaFinal, conta.valor, posicao, meioSolicitado);
    if (!validacao.permitido) {
      await addAuditLog(`[BLOQUEIO CUSTÓDIA] Baixa de conta ${conta.id} (${conta.fornecedor} - R$ ${conta.valor.toFixed(2)}) rejeitada: ${validacao.mensagem}`);
      throw new Error(validacao.mensagem);
    }

    await databaseService.addDespesa(
      {
        data: dataPagamento,
        filialId: conta.filialId,
        categoria: conta.categoria,
        fornecedor: conta.fornecedor,
        descricao: conta.descricao || `Pagamento de conta agendada: ${conta.fornecedor}`,
        valor: conta.valor,
        formaPagamento: formaFinal,
        meioFinanceiro: validacao.meio,
        status: 'Efetivado',
        contaPagarId: conta.id,
        comprovanteNome: conta.comprovanteNome,
        comprovanteUrl: conta.comprovanteUrl,
        comprovantePath: conta.comprovantePath,
        cancelado: false,
        criadoPor: currentUser?.name || 'Tesoureiro'
      },
      currentUser || undefined
    );

    await databaseService.updateContaPagar(
      contaId,
      {
        situacao: 'Pago',
        pagoEm: dataPagamento,
        formaPagamento: formaFinal,
        meioPagamento: validacao.meio
      },
      currentUser || undefined
    );

    await addAuditLog(`[BAIXA CONTA A PAGAR] ${conta.fornecedor} - R$ ${conta.valor.toFixed(2)} paga via ${formaFinal} (${validacao.meio}) e convertida em despesa.`);
  };

  const handleAddDizimista = async (newDiz: any) => {
    if (!can(currentUser, Permission.LANCAR_RECEITA)) {
      throw new Error('Acesso negado: perfil atual não possui permissão para cadastrar dizimistas.');
    }
    const targetFilial = newDiz.filialId || currentFilial.id;
    if (!canAccessFilialData(currentUser, targetFilial)) {
      throw new Error('Acesso negado: cadastro restrito à própria congregação.');
    }
    return await databaseService.addDizimista({ ...newDiz, filialId: targetFilial });
  };

  const handleAddPrestacao = async (newPr: any) => {
    if (!currentUser || !can(currentUser, Permission.SUBMETER_PRESTACAO)) {
      throw new Error('Acesso negado: apenas Tesoureiro ou 2º Tesoureiro podem submeter prestação de contas.');
    }
    const targetFilial = newPr.filialId || currentUser.filialId;
    if (!canAccessFilialData(currentUser, targetFilial)) {
      throw new Error('Acesso negado: submissão restrita à própria congregação.');
    }
    await databaseService.submeterPrestacaoComFechamento({
      filialId: targetFilial,
      mesReferencia: newPr.mesReferencia,
      enviadoPor: currentUser.name,
      submitterUser: currentUser,
      observacoes: newPr.observacoes
    });
  };

  const handleDarCienciaDirigente = async (id: string, observacoes?: string) => {
    if (!currentUser) {
      throw new Error('Sessão não autenticada.');
    }
    await databaseService.darCienciaDirigente(id, currentUser, observacoes);
  };

  const handleApprovePrestacao = async (id: string, action: 'Aprovado' | 'Rejeitado', observacoes?: string) => {
    if (!currentUser) {
      throw new Error('Sessão não autenticada.');
    }
    if (action === 'Aprovado') {
      await databaseService.homologarPrestacaoSede(id, currentUser, observacoes);
    } else {
      await databaseService.devolverPrestacaoSede(id, currentUser, observacoes || '');
    }
  };

  const handleUpdatePrestacao = async (id: string, partial: Partial<PrestacaoContas>) => {
    if (!can(currentUser, Permission.HOMOLOGAR_PRESTACAO_SEDE) && !can(currentUser, Permission.SUBMETER_PRESTACAO)) {
      throw new Error('Acesso negado para atualizar prestação de contas.');
    }
    const alvo = prestacoes.find(p => p.id === id);
    if (alvo && !canAccessFilialData(currentUser, alvo.filialId)) {
      throw new Error('Acesso negado: alteração restrita à própria congregação.');
    }
    await databaseService.updatePrestacao(id, partial);
  };

  const handleApproveDespesa = async (id: string, action: 'Aprovado' | 'Rejeitado') => {
    if (!can(currentUser, Permission.HOMOLOGAR_PRESTACAO_SEDE)) {
      throw new Error('Apenas a Tesouraria da Sede autorizada pode homologar despesas.');
    }
    await databaseService.updateDespesa(id, { status: action }, currentUser || undefined);
  };

  const handleSaveOrcamento = async (item: OrcamentoAnual) => {
    if (!can(currentUser, Permission.LANCAR_DESPESA) || !canAccessFilialData(currentUser, item.filialId)) {
      throw new Error('Acesso negado para editar orçamento.');
    }
    await databaseService.saveOrcamento(item);
  };

  const handleUpdateTransacao = async (id: string, updates: Partial<TransacaoBancaria>) => {
    if (!can(currentUser, Permission.LANCAR_RECEITA)) {
      throw new Error('Acesso negado para conciliação bancária.');
    }
    await databaseService.updateTransacaoBancaria(id, updates);
  };

  const handleSaveTransacoes = async (items: TransacaoBancaria[]) => {
    if (!can(currentUser, Permission.LANCAR_RECEITA)) {
      throw new Error('Acesso negado para conciliação bancária.');
    }
    await databaseService.saveTransacoesBancarias(items);
  };

  const handleSavePeriodoEncerramento = async (periodo: string) => {
    if (!can(currentUser, Permission.HOMOLOGAR_PRESTACAO_SEDE)) {
      throw new Error('Apenas a Tesouraria da Sede autorizada pode encerrar competências.');
    }
    await databaseService.savePeriodoEncerramento(currentFilial.id, periodo, currentUser?.name);
  };

  const handleAddPatrimonio = async (newPat: any) => {
    if (!can(currentUser, Permission.GERIR_PATRIMONIO)) {
      throw new Error('Acesso negado: perfil atual não possui permissão para gestão patrimonial.');
    }
    const targetFilial = newPat.filialId || currentFilial.id;
    if (!canAccessFilialData(currentUser, targetFilial)) {
      throw new Error('Acesso negado: gestão patrimonial restrita à própria congregação.');
    }
    return await databaseService.addPatrimonio(
      { ...newPat, filialId: targetFilial },
      undefined,
      currentUser || undefined
    );
  };

  const handleUpdatePatrimonio = async (id: string, updates: any) => {
    if (!can(currentUser, Permission.GERIR_PATRIMONIO)) {
      throw new Error('Acesso negado: perfil atual não possui permissão para alterar patrimônio.');
    }
    const alvo = patrimonios.find(p => p.id === id);
    if (alvo && !canAccessFilialData(currentUser, alvo.filialId)) {
      throw new Error('Acesso negado: gestão patrimonial restrita à própria congregação.');
    }
    await databaseService.updatePatrimonio(id, updates, currentUser || undefined);
  };

  const handleDeletePatrimonio = async (id: string) => {
    if (!can(currentUser, Permission.GERIR_PATRIMONIO)) {
      throw new Error('Acesso negado: perfil atual não possui permissão para baixar patrimônio.');
    }
    const alvo = patrimonios.find(p => p.id === id);
    if (alvo && !canAccessFilialData(currentUser, alvo.filialId)) {
      throw new Error('Acesso negado: baixa patrimonial restrita à própria congregação.');
    }
    await databaseService.deletePatrimonio(id, currentUser || undefined);
  };

  if (!currentUser) {
    if (isResettingPassword) {
      return (
        <ResetPassword
          onSuccess={() => setIsResettingPassword(false)}
          onCancel={() => setIsResettingPassword(false)}
        />
      );
    }
    return (
      <Login 
        onLoginSuccess={handleLoginSuccess} 
        onShowRecovery={() => setIsResettingPassword(true)} 
        portalMode={portalMode}
        onPortalModeChange={handlePortalModeChange}
      />
    );
  }

  const isSedeUser = currentUser.filialId === 'SEDE';
  const effectiveFilial = isSedeUser
    ? currentFilial
    : (filiaisList.find(f => f.id === currentUser.filialId) || currentFilial);
  const filiaisVisiveis = isSedeUser
    ? filiaisList
    : filiaisList.filter(f => f.id === currentUser.filialId);
  const receitasVisiveis = isSedeUser
    ? receitas
    : receitas.filter(r => r.filialId === currentUser.filialId);
  const despesasVisiveis = isSedeUser
    ? despesas
    : despesas.filter(d => d.filialId === currentUser.filialId);
  const contasVisiveis = isSedeUser
    ? contasPagar
    : contasPagar.filter(c => c.filialId === currentUser.filialId);
  const dizimistasVisiveis = isSedeUser
    ? dizimistas
    : dizimistas.filter(d => d.filialId === currentUser.filialId);
  const prestacoesVisiveis = isSedeUser
    ? prestacoes
    : prestacoes.filter(p => p.filialId === currentUser.filialId);
  const patrimoniosVisiveis = isSedeUser
    ? patrimonios
    : patrimonios.filter(p => p.filialId === currentUser.filialId);
  const aberturasVisiveis = isSedeUser
    ? aberturas
    : aberturas.filter(a => a.filialId === currentUser.filialId);
  const transferenciasVisiveis = isSedeUser
    ? transferenciasCustodia
    : transferenciasCustodia.filter(t => t.filialId === currentUser.filialId);
  const sessoesVisiveis = isSedeUser
    ? sessoesCulto
    : sessoesCulto.filter(s => s.filialId === currentUser.filialId);
  const logsVisiveis = isSedeUser
    ? auditoriaLogs
    : auditoriaLogs.filter(l => !l.filial_id || l.filial_id === currentUser.filialId);

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-800 dark:text-slate-100 flex flex-col transition-colors duration-200 border-t-4 border-t-blue-600">
      
      {/* Header element */}
      <Header 
        currentUser={currentUser} 
        onUserChange={handleUserChange}
        currentFilial={effectiveFilial} 
        onFilialChange={handleFilialChange}
        filiais={filiaisVisiveis}
        theme={theme}
        toggleTheme={toggleTheme}
        pendingBillsCount={0}
        pendingReportsCount={0}
        pendingReceiptsCount={0}
        pendingTransferenciasCount={0}
        onLogout={handleLogout}
        isSimulatedOffline={isSimulatedOffline}
        setIsSimulatedOffline={setIsSimulatedOffline}
        isEffectiveOffline={isEffectiveOffline}
        onNavigateTab={(tab) => navigateTabSafe(tab as TabId)}
        onOpenComprovantes={() => {}}
        onOpenTransferencias={() => {}}
        portalMode={portalMode}
      />

      <div className="flex-1 flex flex-col md:flex-row w-full max-w-[1600px] mx-auto">
        {/* Sidebar Nav menu */}
        <Sidebar 
          activeTab={activeTab} 
          setActiveTab={navigateTabSafe} 
          currentUser={currentUser} 
          onChangePasswordClick={() => setIsChangePasswordOpen(true)}
        />

        {/* Primary Screen Area */}
        <main className="flex-1 p-4 md:p-6 lg:p-8 space-y-6 overflow-hidden w-full min-w-0">
          {(storageIntegrityError || isCloudSyncError) && (
            <div className="bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 rounded-2xl p-4 flex items-start gap-3 text-xs text-rose-800 dark:text-rose-200">
              <ShieldAlert className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <strong className="block font-black">Falha de Integridade de Persistência (Fail-Closed)</strong>
                <span>
                  {storageIntegrityError || 'Não foi possível validar o armazenamento oficial. Operações financeiras foram bloqueadas para evitar saldos não certificados.'}
                </span>
              </div>
            </div>
          )}

          {!canAccessTab(currentUser, activeTab) && (
            <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-3xl p-6 text-center space-y-2">
              <ShieldAlert className="h-8 w-8 text-rose-600 mx-auto" />
              <h2 className="text-sm font-black text-rose-800 dark:text-rose-200">
                Acesso bloqueado por governança RBAC
              </h2>
              <p className="text-xs text-rose-600 dark:text-rose-300">
                O perfil atual não possui permissão para acessar este módulo.
              </p>
            </div>
          )}

          {activeTab === 'tesouraria-facil' && canAccessTab(currentUser, 'tesouraria-facil') && (
            <TesourariaFacil2 
              currentUser={currentUser}
              currentFilial={effectiveFilial}
              filiais={filiaisVisiveis}
              receitas={receitasVisiveis}
              despesas={despesasVisiveis}
              contasPagar={contasVisiveis}
              prestacoes={prestacoesVisiveis}
              patrimonios={patrimoniosVisiveis}
              dizimistas={dizimistasVisiveis}
              aberturas={aberturasVisiveis}
              closedMonths={closedMonths}
              transferenciasCustodia={transferenciasVisiveis}
              sessoesCulto={sessoesVisiveis}
              isHydratingAberturas={isHydratingAberturas}
              initialModal={localModalTrigger}
              onModalChange={(m) => setLocalModalTrigger(m)}
              onAddReceita={handleAddReceita}
              onAddDespesa={handleAddDespesa}
              onAddTransferenciaCustodia={handleAddTransferenciaCustodia}
              onAddSessaoCulto={handleAddSessaoCulto}
              onAddContaPagar={handleAddContaPagar}
              onAddDizimista={handleAddDizimista}
              onPayContaPagar={async (id, forma, meio) => handlePayConta(id, new Date().toISOString().split('T')[0], forma, meio)}
              onAddPrestacao={handleAddPrestacao}
              onDarCienciaDirigente={(id) => handleDarCienciaDirigente(id)}
              onDevolverPrestacao={(id, motivo) => handleApprovePrestacao(id, 'Rejeitado', motivo)}
              onAddPatrimonio={handleAddPatrimonio}
              onUpdatePatrimonio={handleUpdatePatrimonio}
              onSwitchToErpCompleto={() => navigateTabSafe('dashboard')}
              onNavigateTab={(tab) => navigateTabSafe(tab as TabId)}
            />
          )}

          {activeTab === 'dashboard' && canAccessTab(currentUser, 'dashboard') && (
            <DashboardSede 
              receitas={receitasVisiveis} 
              despesas={despesasVisiveis} 
              contasPagar={contasVisiveis} 
              prestacoes={prestacoesVisiveis}
              patrimonios={patrimoniosVisiveis}
              filiais={filiaisVisiveis}
              onNavigateToTesourariaFacil={() => navigateTabSafe('tesouraria-facil')}
            />
          )}

          {activeTab === 'receitas' && canAccessTab(currentUser, 'receitas') && (
            <ReceitasList 
              receitas={receitasVisiveis} 
              onAddReceita={handleAddReceita}
              onRetificarReceita={handleRetificarReceita}
              closedMonths={closedMonths}
              prestacoes={prestacoesVisiveis}
              currentUser={currentUser}
              currentFilial={effectiveFilial}
              dizimistas={dizimistasVisiveis}
              portalMode={portalMode}
              filiais={filiaisVisiveis}
            />
          )}

          {activeTab === 'despesas' && canAccessTab(currentUser, 'despesas') && (
            <DespesasList 
              despesas={despesasVisiveis} 
              onAddDespesa={handleAddDespesa}
              onRetificarDespesa={handleRetificarDespesa}
              closedMonths={closedMonths}
              prestacoes={prestacoesVisiveis}
              currentUser={currentUser}
              currentFilial={effectiveFilial}
              onApproveDespesa={handleApproveDespesa}
              portalMode={portalMode}
              filiais={filiaisVisiveis}
            />
          )}

          {activeTab === 'contas-pagar' && canAccessTab(currentUser, 'contas-pagar') && (
            <ContasPagarList 
              contasPagar={contasVisiveis} 
              onAddContaPagar={handleAddContaPagar}
              onPayConta={handlePayConta}
              currentUser={currentUser}
              currentFilial={effectiveFilial}
              portalMode={portalMode}
              filiais={filiaisVisiveis}
            />
          )}

          {activeTab === 'dizimistas' && canAccessTab(currentUser, 'dizimistas') && (
            <DizimistasList 
              dizimistas={dizimistasVisiveis} 
              isLoading={isHydratingDizimistas}
              onAddDizimista={handleAddDizimista}
              receitas={receitasVisiveis}
              onAddReceita={handleAddReceita}
              currentUser={currentUser}
              currentFilial={effectiveFilial}
              portalMode={portalMode}
              filiais={filiaisVisiveis}
            />
          )}

          {activeTab === 'prestacoes' && canAccessTab(currentUser, 'prestacoes') && (
            <PrestacoesList 
              prestacoes={prestacoesVisiveis} 
              onAddPrestacao={handleAddPrestacao}
              onApprovePrestacao={handleApprovePrestacao}
              onDarCienciaDirigente={handleDarCienciaDirigente}
              onUpdatePrestacao={handleUpdatePrestacao}
              currentUser={currentUser}
              currentFilial={effectiveFilial}
              receitas={receitasVisiveis}
              despesas={despesasVisiveis}
              aberturas={aberturasVisiveis}
              transferenciasCustodia={transferenciasVisiveis}
              closedMonths={closedMonths}
              portalMode={portalMode}
              filiais={filiaisVisiveis}
            />
          )}

          {activeTab === 'relatorios' && canAccessTab(currentUser, 'relatorios') && (
            <RelatoriosList 
              receitas={receitasVisiveis} 
              despesas={despesasVisiveis} 
              contasPagar={contasVisiveis}
              dizimistas={dizimistasVisiveis}
              currentUser={currentUser}
              currentFilial={effectiveFilial}
              addAuditLog={addAuditLog}
              closedMonths={closedMonths}
              onSavePeriodoEncerramento={handleSavePeriodoEncerramento}
              patrimonios={patrimoniosVisiveis}
              prestacoes={prestacoesVisiveis}
              aberturas={aberturasVisiveis}
              transferenciasCustodia={transferenciasVisiveis}
              auditoriaLogs={logsVisiveis}
              filiais={filiaisVisiveis}
            />
          )}

          {activeTab === 'conciliacao' && canAccessTab(currentUser, 'conciliacao') && (
            <ConciliacaoBancaria 
              receitas={receitasVisiveis}
              despesas={despesasVisiveis}
              onAddReceita={handleAddReceita}
              onAddDespesa={handleAddDespesa}
              currentUser={currentUser}
              currentFilial={effectiveFilial}
              transacoesBancarias={transacoesBancarias}
              onUpdateTransacao={handleUpdateTransacao}
              onSaveTransacoes={handleSaveTransacoes}
            />
          )}

          {activeTab === 'fluxo-projetado' && canAccessTab(currentUser, 'fluxo-projetado') && (
            <FluxoCaixaProjetado 
              receitas={receitasVisiveis}
              despesas={despesasVisiveis}
              contasPagar={contasVisiveis}
              currentUser={currentUser}
              currentFilial={effectiveFilial}
            />
          )}

          {activeTab === 'orcamento' && canAccessTab(currentUser, 'orcamento') && (
            <OrcamentoAnualView 
              currentUser={currentUser}
              currentFilial={effectiveFilial}
              despesas={despesasVisiveis}
              orcamentos={orcamentos}
              onSaveOrcamento={handleSaveOrcamento}
            />
          )}

          {activeTab === 'projecao-ia' && canAccessTab(currentUser, 'projecao-ia') && (
            <ProjecaoPreditivaIA 
              receitas={receitasVisiveis}
              despesas={despesasVisiveis}
              currentUser={currentUser}
              currentFilial={effectiveFilial}
            />
          )}

          {activeTab === 'auditoria' && canAccessTab(currentUser, 'auditoria') && (
            <AuditoriaList logs={logsVisiveis} />
          )}

          {activeTab === 'usuarios' && canAccessTab(currentUser, 'usuarios') && (
            <UsuariosManager currentUser={currentUser} />
          )}

          {activeTab === 'configuracoes' && canAccessTab(currentUser, 'configuracoes') && (
            <ConfiguracoesInstitucional 
              config={instConfig}
              onSaveConfig={setInstConfig}
              filiais={filiaisVisiveis}
              onSaveFiliais={setFiliaisList}
              currentUser={currentUser}
              currentFilial={effectiveFilial}
            />
          )}

          {activeTab === 'supabase' && canAccessTab(currentUser, 'supabase') && (
            <SupabaseExport />
          )}

          {activeTab === 'pwa' && canAccessTab(currentUser, 'pwa') && (
            <PWAManager 
              receitas={receitasVisiveis}
              despesas={despesasVisiveis}
              contasPagar={contasVisiveis}
              currentUser={currentUser}
              currentFilial={effectiveFilial}
              isSimulatedOffline={isSimulatedOffline}
              setIsSimulatedOffline={setIsSimulatedOffline}
              onAddReceita={handleAddReceita}
              onAddDespesa={handleAddDespesa}
              isOnline={isOnline}
            />
          )}

          {activeTab === 'caixas' && canAccessTab(currentUser, 'caixas') && (
            <ControleCaixaFisico 
              currentUser={currentUser}
              currentFilial={effectiveFilial}
              addAuditLog={addAuditLog}
            />
          )}

          {activeTab === 'patrimonio' && canAccessTab(currentUser, 'patrimonio') && (
            <PatrimonioList 
              patrimonios={patrimoniosVisiveis}
              isLoading={isHydratingPatrimonio}
              onAddPatrimonio={handleAddPatrimonio}
              onUpdatePatrimonio={handleUpdatePatrimonio}
              onDeletePatrimonio={handleDeletePatrimonio}
              currentUser={currentUser}
              currentFilial={effectiveFilial}
              addAuditLog={addAuditLog}
              auditoriaLogs={logsVisiveis}
              portalMode={portalMode}
            />
          )}
        </main>
      </div>

      {/* Change Password Modal */}
      {currentUser && (
        <ChangePasswordModal 
          isOpen={isChangePasswordOpen} 
          onClose={() => setIsChangePasswordOpen(false)} 
          currentUser={currentUser} 
        />
      )}

      {/* Pending Sync Logout Modal */}
      {currentUser && (
        <PendingSyncLogoutModal
          isOpen={isPendingSyncLogoutModalOpen}
          pendingCount={syncService.getPendingQueueCount()}
          currentUser={currentUser}
          currentFilial={currentFilial}
          onClose={() => setIsPendingSyncLogoutModalOpen(false)}
          onConfirmLogoutWithoutSync={executeLogout}
          onSuccessSyncAndLogout={executeLogout}
        />
      )}
    </div>
  );
}
