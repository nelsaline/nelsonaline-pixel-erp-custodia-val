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
import { PainelHomologacaoRetificacoes } from './components/retificacao/PainelHomologacaoRetificacoes';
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
import { can, Permission } from './lib/permissions';
import { getPostLoginTab, getRoleFallbackTab, shouldForceAdminPortal } from './lib/authNavigation';

import { 
  User, Filial, Receita, Despesa, ContaPagar, Dizimista, PrestacaoContas, AuditoriaLog, UserRole, OrcamentoAnual, TransacaoBancaria, Patrimonio, MeioFinanceiro, TransferenciaEmergencialSede, AberturaFinanceiraUnidade
} from './types';
import { sugerirMeioFinanceiro } from './utils/financeiroSegregado';
import { getSituacaoPrestacao } from './utils/governanceUtils';
import { carregarFiliaisSanitizadas } from './lib/consolidacaoEngine';
import { 
  listUsers, listFiliais, initialReceitas, initialDespesas, initialContasPagar, 
  initialDizimistas, initialPrestacoes, initialAuditoriaLogs, initialOrcamentos, initialTransacoesBancarias, initialPatrimonios,
  initialDirigentesFiliais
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
      setActiveTab('tesouraria-facil');
    } else if (mode === 'admin') {
      setActiveTab('dashboard');
    }
  };

  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('st_current_user');
    return saved ? JSON.parse(saved) : null;
  });

  const [currentFilial, setCurrentFilial] = useState<Filial>(() => {
    const saved = localStorage.getItem('st_current_filial');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        const aligned = listFiliais.find(f => f.id === parsed.id);
        if (aligned) return aligned;
      } catch (e) {
        console.error('Erro ao ler filial do cache, resetando para padrão:', e);
      }
    }
    return listFiliais[0];
  });

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('st_theme');
    if (saved === 'dark') return 'dark';
    return 'light';
  });

  const [activeTab, setActiveTab] = useState<TabId>(() => {
    const saved = localStorage.getItem('st_active_tab') as TabId;
    if (saved) return saved;

    if (typeof window !== 'undefined') {
      const path = window.location.pathname.toLowerCase();
      if (path.startsWith('/filial') || path.startsWith('/congregacao') || window.location.search.includes('portal=filial')) {
        return 'tesouraria-facil';
      }
      const savedSessionMode = sessionStorage.getItem('st_portal_mode');
      if (savedSessionMode === 'filial') return 'tesouraria-facil';
    }

    const userSaved = localStorage.getItem('st_current_user');
    if (userSaved) {
      try {
        const u = JSON.parse(userSaved);
        if (u.role === 'TESOUREIRO' || u.role === 'DIRIGENTE_LOCAL' || u.filialId !== 'SEDE') {
          return 'tesouraria-facil';
        }
      } catch (e) {}
    }
    return 'dashboard';
  });

  const [isResettingPassword, setIsResettingPassword] = useState<boolean>(false);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState<boolean>(false);

  const [receitas, setReceitas] = useState<Receita[]>(() => {
    const saved = localStorage.getItem('st_receitas');
    if (saved) {
      try { return JSON.parse(saved); } catch {}
    }
    return isSupabaseConfigured ? [] : initialReceitas;
  });

  // Função centralizada para reconciliação de dados canônicos (G3-FIX fallback offline)
  const reconciliarDespesasCanonicas = (listaBase: Despesa[]): Despesa[] => {
    if (isSupabaseConfigured) return listaBase;
    let list = [...listaBase];
    const canonicalIds = ['des_canon_09_01', 'des_canon_09_01_v2', 'des_canon_09_02', 'des_canon_09_03', 'des_ret_01'];
    
    canonicalIds.forEach(id => {
      const canonical = initialDespesas.find(d => d.id === id);
      if (canonical && !list.some(d => d.id === id)) {
        list.push(canonical);
      } else if (canonical) {
        const idx = list.findIndex(d => d.id === id);
        if (idx !== -1) {
          list[idx] = { 
            ...list[idx], 
            ...canonical,
            cancelado: canonical.cancelado ?? false,
            statusContabil: canonical.statusContabil ?? undefined
          };
        }
      }
    });
    return list;
  };

  const [despesas, setDespesas] = useState<Despesa[]>(() => {
    const saved = localStorage.getItem('st_despesas');
    const rawList: Despesa[] = saved ? (() => { try { return JSON.parse(saved); } catch { return []; } })() : (isSupabaseConfigured ? [] : [...initialDespesas]);
    const list = isSupabaseConfigured ? rawList : reconciliarDespesasCanonicas(rawList);

    return list.map(d => {
      const isHistorical = Boolean((d.data && d.data < '2026-08-01') || d.id.startsWith('des_h') || d.id.startsWith('des_init_'));
      const hasAttachment = Boolean(d.comprovanteUrl || d.comprovantePath);
      const isFisico = d.comprovanteTipo === 'FISICO_ENVELOPE' || d.comprovanteEstado === 'FISICO';
      const isValidado = d.comprovanteEstado === 'VALIDADO' || (isHistorical && !d.motivoDevolucao);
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
    const saved = localStorage.getItem('st_contas_pagar');
    if (saved) {
      try { return JSON.parse(saved); } catch {}
    }
    return isSupabaseConfigured ? [] : initialContasPagar;
  });

  const [dizimistas, setDizimistas] = useState<Dizimista[]>(() => {
    const saved = localStorage.getItem('st_dizimistas');
    if (saved) {
      try {
        const parsed: Dizimista[] = JSON.parse(saved);
        if (parsed && parsed.length > 0) return parsed;
      } catch {}
    }
    return [];
  });

  useEffect(() => {
    localStorage.setItem('st_dizimistas', JSON.stringify(dizimistas));
  }, [dizimistas]);

  const [prestacoes, setPrestacoes] = useState<PrestacaoContas[]>(() => {
    // Em ambiente Supabase ativo (produção), inicializar com cache sincronizado ou array vazio (sem mock/fixtures)
    if (isSupabaseConfigured) {
      const saved = localStorage.getItem('st_prestacoes');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed;
          }
        } catch {}
      }
      return [];
    }

    const saved = localStorage.getItem('st_prestacoes');
    if (saved) {
      try {
        const parsed: PrestacaoContas[] = JSON.parse(saved);
        
        // COR-014-FIX: Garantir que o estado canônico (v2) prevaleça sobre cache obsoleto (v1)
        const canonicalVersions = new Map(initialPrestacoes.map(p => [`${p.filialId}-${p.mesReferencia}`, p.versao || 1]));
        
        const cleaned = parsed.filter(p => {
          // Remoções permanentes de dados obsoletos/congelados
          if (p.id === 'pr_01' || p.id === 'pr_02' || p.id === 'pr_03') return false;
          
          // Validação de Versão: Se existir uma versão canônica superior ou igual para o mesmo período/filial, 
          // descartamos a versão local para forçar a sincronização com o mockData atualizado.
          const key = `${p.filialId}-${p.mesReferencia}`;
          const canonicalVer = canonicalVersions.get(key);
          if (canonicalVer !== undefined && (p.versao || 1) < canonicalVer) {
            return false;
          }
          
          // Caso específico da FILIAL_01 Set/2026: garantir ID canônico
          if (p.filialId === 'FILIAL_01' && p.mesReferencia === '2026-09' && p.id !== 'pr-bairro-industrias-2026-09') return false;

          return true;
        });

        // Adiciona registros canônicos ausentes (incluindo os que foram filtrados por versão acima)
        initialPrestacoes.forEach(ip => {
          const key = `${ip.filialId}-${ip.mesReferencia}`;
          if (!cleaned.some(p => p.filialId === ip.filialId && p.mesReferencia === ip.mesReferencia)) {
            cleaned.unshift(ip);
          } else {
            const localIdx = cleaned.findIndex(p => p.filialId === ip.filialId && p.mesReferencia === ip.mesReferencia);
            if (localIdx !== -1 && ((cleaned[localIdx].versao || 1) < (ip.versao || 1) || (cleaned[localIdx].situacao !== ip.situacao && ip.situacao === 'Homologada pela Sede'))) {
              cleaned[localIdx] = ip;
            }
          }
        });

        return cleaned;
      } catch {
        return initialPrestacoes;
      }
    }
    return initialPrestacoes;
  });

  const [auditoriaLogs, setAuditoriaLogs] = useState<AuditoriaLog[]>(() => {
    const saved = localStorage.getItem('st_auditoria_logs');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        return isSupabaseConfigured ? [] : initialAuditoriaLogs;
      }
    }
    return isSupabaseConfigured ? [] : initialAuditoriaLogs;
  });

  const [orcamentos, setOrcamentos] = useState<OrcamentoAnual[]>(() => {
    const saved = localStorage.getItem('st_orcamentos_anual');
    if (saved !== null) {
      try {
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }
    return [];
  });

  const [transacoesBancarias, setTransacoesBancarias] = useState<TransacaoBancaria[]>(() => {
    const saved = localStorage.getItem('st_transacoes_bancarias');
    if (saved !== null) {
      try {
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }
    return [];
  });

  const [patrimonios, setPatrimonios] = useState<Patrimonio[]>(() => {
    const saved = localStorage.getItem('st_patrimonios');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        return isSupabaseConfigured ? [] : initialPatrimonios;
      }
    }
    return isSupabaseConfigured ? [] : initialPatrimonios;
  });

  const [isHydratingPatrimonio, setIsHydratingPatrimonio] = useState<boolean>(() => {
    if (!isSupabaseConfigured) return false;
    const saved = localStorage.getItem('st_patrimonios');
    return !saved;
  });

  const [isHydratingDizimistas, setIsHydratingDizimistas] = useState<boolean>(() => {
    if (!isSupabaseConfigured) return false;
    const saved = localStorage.getItem('st_dizimistas');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return false;
      } catch {}
    }
    return true;
  });

  const [transferenciasEmergenciais, setTransferenciasEmergenciais] = useState<TransferenciaEmergencialSede[]>(() => {
    const saved = localStorage.getItem('st_transferencias_emergenciais');
    return saved ? JSON.parse(saved) : [];
  });

  const [instConfig, setInstConfig] = useState<ConfiguracaoInstitucional>(() => {
    const saved = localStorage.getItem('st_config_institucional');
    return saved ? JSON.parse(saved) : CONFIG_INSTITUCIONAL;
  });

  const [filiaisList, setFiliaisList] = useState<Filial[]>(() => {
    const saved = localStorage.getItem('st_filiais');
    return carregarFiliaisSanitizadas(saved);
  });

  const [closedMonths, setClosedMonths] = useState<string[]>(() => {
    const saved = localStorage.getItem('st_closed_months');
    if (saved) {
      try {
        const parsed: string[] = JSON.parse(saved);
        return parsed;
      } catch {
        return [];
      }
    }
    return [];
  });

  const [aberturas, setAberturas] = useState<AberturaFinanceiraUnidade[]>(() => {
    const saved = localStorage.getItem('st_aberturas_unidade');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch {}
    }
    return [];
  });

  const [isHydratingAberturas, setIsHydratingAberturas] = useState<boolean>(true);

  const [isSimulatedOffline, setIsSimulatedOffline] = useState<boolean>(() => {
    return localStorage.getItem('st_pwa_simulated_offline') === 'true';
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

  // --- Service Worker Update Listener ---
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistration().then((reg) => {
        if (!reg) return;
        reg.addEventListener('updatefound', () => {
          const newWorker = reg.installing;
          if (newWorker) {
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                setSwUpdateAvailable(true);
              }
            });
          }
        });
        if (reg.waiting) {
          setSwUpdateAvailable(true);
        }
      });
    }
  }, []);

  // --- 2. Side-Effects Persisting & Theme Management ---
  useEffect(() => {
    localStorage.setItem('st_pwa_simulated_offline', String(isSimulatedOffline));
  }, [isSimulatedOffline]);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      const pendingCount = syncService.getPendingQueueCount();
      if (pendingCount > 0) {
        e.preventDefault();
        e.returnValue = `Atenção: Existem ${pendingCount} lançamento(s) na fila offline aguardando sincronização.`;
        return e.returnValue;
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification(`${CONFIG_INSTITUCIONAL.nomeFantasia} 📶`, {
          body: 'Conexão física restabelecida! Sincronização operacional ativa.',
          icon: CONFIG_INSTITUCIONAL.logomarca
        });
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification(`${CONFIG_INSTITUCIONAL.nomeFantasia} ⚠️`, {
          body: 'Sem conexão com a internet. Lançamentos serão guardados offline.',
          icon: CONFIG_INSTITUCIONAL.logomarca
        });
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    localStorage.setItem('st_current_user', JSON.stringify(currentUser));
    localStorage.setItem('st_current_filial', JSON.stringify(currentFilial));
  }, [currentUser, currentFilial]);

  // Alinhamento rígido: se o usuário logado for de filial, não permite visualizar outra filial (Sede/Executive pode alternar)
  useEffect(() => {
    if (currentUser) {
      const canSwitch = (currentUser.role === 'ADMIN' || currentUser.role === 'PASTOR' || currentUser.role === 'TESOUREIRO' || currentUser.role === 'SEGUNDO_TESOUREIRO') && currentUser.filialId === 'SEDE';
      if (!canSwitch && currentFilial.id !== currentUser.filialId) {
        const userFilial = (filiaisList && filiaisList.length > 0 ? filiaisList.find(f => f.id === currentUser.filialId) : undefined) || listFiliais.find(f => f.id === currentUser.filialId) || listFiliais[0];
        setCurrentFilial(userFilial);
      }
    }
  }, [currentUser, currentFilial.id]);

  useEffect(() => {
    localStorage.setItem('st_theme', theme);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('st_config_institucional', JSON.stringify(instConfig));
  }, [instConfig]);

  useEffect(() => {
    localStorage.setItem('st_filiais', JSON.stringify(filiaisList));
  }, [filiaisList]);

  useEffect(() => {
    localStorage.setItem('st_active_tab', activeTab);
  }, [activeTab]);

  // Guard de segurança: redireciona para 'dashboard' se a aba ativa não for permitida para o perfil logado ou para o portal ativo
  useEffect(() => {
    if (!currentUser) return;

    // Administração técnica nunca deve ser redirecionada ao painel financeiro nem permanecer no portal de congregação.
    // O perfil ADMIN_TI tem entrada exclusiva nas áreas técnicas permitidas pela Sidebar/permissões.
    if (shouldForceAdminPortal(currentUser.role, portalMode)) {
      setPortalMode('admin');
      sessionStorage.setItem('st_portal_mode', 'admin');
      if (typeof window !== 'undefined' && window.location.pathname !== '/') {
        window.history.replaceState({}, '', '/');
      }
      setActiveTab('configuracoes');
      return;
    }

    // Guard de Navegação Cruzada entre Portais (Congregações vs Sede)
    if (portalMode === 'filial') {
      const restrictedAdminTabs: TabId[] = ['usuarios', 'auditoria', 'configuracoes', 'supabase'];
      if (restrictedAdminTabs.includes(activeTab)) {
        setActiveTab('dashboard');
        setCrossPortalAlert("Você está utilizando o Portal das Congregações. As funcionalidades administrativas da Sede não estão disponíveis neste ambiente.");
        return;
      }
    }

    const allowedRolesMap: Record<string, string[]> = {
      'tesouraria-facil': ['ADMIN', 'ADMIN_GERAL', 'PASTOR', 'TESOUREIRO', 'SEGUNDO_TESOUREIRO', 'DIRIGENTE_LOCAL'],
      dashboard: ['ADMIN', 'ADMIN_GERAL', 'PASTOR', 'TESOUREIRO', 'SEGUNDO_TESOUREIRO', 'DIRIGENTE_LOCAL'],
      caixas: ['ADMIN', 'ADMIN_GERAL', 'PASTOR', 'TESOUREIRO', 'SEGUNDO_TESOUREIRO', 'DIRIGENTE_LOCAL'],
      receitas: ['ADMIN', 'ADMIN_GERAL', 'PASTOR', 'TESOUREIRO', 'SEGUNDO_TESOUREIRO', 'DIRIGENTE_LOCAL'],
      dizimistas: ['ADMIN', 'ADMIN_GERAL', 'PASTOR', 'TESOUREIRO', 'SEGUNDO_TESOUREIRO', 'DIRIGENTE_LOCAL'],
      despesas: ['ADMIN', 'ADMIN_GERAL', 'PASTOR', 'TESOUREIRO', 'SEGUNDO_TESOUREIRO', 'DIRIGENTE_LOCAL'],
      retificacoes: ['PASTOR', 'TESOUREIRO'],
      'contas-pagar': ['ADMIN', 'ADMIN_GERAL', 'PASTOR', 'TESOUREIRO', 'SEGUNDO_TESOUREIRO', 'DIRIGENTE_LOCAL'],
      patrimonio: ['ADMIN', 'ADMIN_GERAL', 'PASTOR', 'TESOUREIRO', 'SEGUNDO_TESOUREIRO', 'DIRIGENTE_LOCAL'],
      prestacoes: ['ADMIN', 'ADMIN_GERAL', 'PASTOR', 'TESOUREIRO', 'SEGUNDO_TESOUREIRO', 'DIRIGENTE_LOCAL'],
      relatorios: ['ADMIN', 'ADMIN_GERAL', 'PASTOR', 'TESOUREIRO', 'SEGUNDO_TESOUREIRO'],
      conciliacao: ['ADMIN', 'ADMIN_GERAL', 'PASTOR', 'TESOUREIRO', 'SEGUNDO_TESOUREIRO'],
      'fluxo-projetado': ['ADMIN', 'ADMIN_GERAL', 'PASTOR', 'TESOUREIRO', 'SEGUNDO_TESOUREIRO', 'DIRIGENTE_LOCAL'],
      orcamento: ['ADMIN', 'ADMIN_GERAL', 'PASTOR', 'TESOUREIRO', 'SEGUNDO_TESOUREIRO', 'DIRIGENTE_LOCAL'],
      'projecao-ia': ['ADMIN', 'ADMIN_GERAL', 'PASTOR', 'TESOUREIRO', 'SEGUNDO_TESOUREIRO', 'DIRIGENTE_LOCAL'],
      auditoria: ['ADMIN', 'ADMIN_GERAL', 'ADMIN_TI', 'PASTOR', 'TESOUREIRO', 'SEGUNDO_TESOUREIRO'],
      usuarios: ['ADMIN', 'ADMIN_GERAL', 'ADMIN_TI', 'PASTOR', 'TESOUREIRO', 'SEGUNDO_TESOUREIRO'],
      configuracoes: ['ADMIN', 'ADMIN_GERAL', 'ADMIN_TI', 'PASTOR', 'TESOUREIRO', 'SEGUNDO_TESOUREIRO'],
      supabase: ['ADMIN', 'ADMIN_GERAL', 'ADMIN_TI'],
      pwa: ['ADMIN', 'ADMIN_GERAL', 'ADMIN_TI', 'PASTOR', 'TESOUREIRO', 'SEGUNDO_TESOUREIRO'],
    };
    const allowed = allowedRolesMap[activeTab] || ['ADMIN', 'PASTOR'];
    if (!allowed.includes(currentUser.role)) {
      // Fallback seguro: ADMIN_TI não possui acesso ao dashboard financeiro.
      setActiveTab(getRoleFallbackTab(currentUser.role));
    }
  }, [activeTab, currentUser, portalMode]);

  // Redirecionamento automático de varredura do QR Code Patrimonial
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const assetCode = params.get('asset') || params.get('codigo');
    if (assetCode) {
      setActiveTab('patrimonio');
    }
  }, []);

  // --- 2. Real-Time Database Synchronization Side-Effects ---
  useEffect(() => {
    if (!currentUser) return;

    const syncData = async () => {
      if (isSupabaseConfigured && supabase?.auth) {
        try {
          await supabase.auth.getSession();
        } catch (authErr) {
          console.warn('Falha ao obter sessão do Supabase durante sincronização:', authErr);
        }
      }

      // 1. Receitas
      let r: Receita[] = [];
      let rSuccess = false;
      try {
        r = await databaseService.getReceitas();
        rSuccess = true;
      } catch (err) {
        console.error('Falha de sincronização de Receitas:', err);
      }

      // 2. Despesas
      let d: Despesa[] = [];
      let dSuccess = false;
      try {
        d = await databaseService.getDespesas();
        dSuccess = true;
      } catch (err) {
        console.error('Falha de sincronização de Despesas:', err);
      }

      // 3. Contas a Pagar
      let cp: any[] = [];
      let cpSuccess = false;
      try {
        cp = await databaseService.getContasPagar();
        cpSuccess = true;
      } catch (err) {
        console.error('Falha de sincronização de Contas a Pagar:', err);
      }

      // 4. Dizimistas
      let diz: Dizimista[] = [];
      let dizSuccess = false;
      try {
        diz = await databaseService.getDizimistas();
        dizSuccess = true;
      } catch (err) {
        console.error('Falha de sincronização de Dizimistas:', err);
      } finally {
        setIsHydratingDizimistas(false);
      }

      // 5. Prestações
      let pr: any[] = [];
      let prSuccess = false;
      try {
        pr = await databaseService.getPrestacoes();
        prSuccess = true;
      } catch (err) {
        console.error('Falha de sincronização de Prestações:', err);
      }

      // 6. Auditoria Logs
      let logs: any[] = [];
      let logsSuccess = false;
      try {
        logs = await databaseService.getAuditoriaLogs();
        logsSuccess = true;
      } catch (err) {
        console.error('Falha de sincronização de Logs de Auditoria:', err);
      }

      // 7. Orçamentos
      let o: any[] = [];
      let oSuccess = false;
      try {
        o = await databaseService.getOrcamentos();
        oSuccess = true;
      } catch (err) {
        console.error('Falha de sincronização de Orçamentos:', err);
      }

      // 8. Transações Bancárias
      let txs: any[] = [];
      let txsSuccess = false;
      try {
        txs = await databaseService.getTransacoesBancarias();
        txsSuccess = true;
      } catch (err) {
        console.error('Falha de sincronização de Transações Bancárias:', err);
      }

      // 9. Patrimônios
      let pat: Patrimonio[] | null = null;
      try {
        pat = await databaseService.getPatrimonios();
      } catch (patErr) {
        console.error('[SYNC PATRIMÔNIO] Falha ao ler patrimônio do Supabase:', patErr);
      } finally {
        setIsHydratingPatrimonio(false);
      }

      // 10. Transferências Emergenciais
      let tf: any[] = [];
      let tfSuccess = false;
      try {
        tf = await databaseService.getTransferenciasEmergenciais();
        tfSuccess = true;
      } catch (err) {
        console.error('Falha de sincronização de Transferências Emergenciais:', err);
      }

      // 11. Aberturas
      let aberturasSync: any[] = [];
      let aberturasSuccess = false;
      try {
        aberturasSync = await databaseService.getAberturas();
        aberturasSuccess = true;
      } catch (err) {
        console.error('Falha de sincronização de Aberturas (Erro 404 esperado se tabela ausente):', err);
      }

      // 12. Períodos Encerrados
      let cm: string[] = [];
      let cmSuccess = false;
      try {
        cm = await databaseService.getPeriodosEncerrados(currentUser.role === 'ADMIN' ? 'all' : currentFilial.id);
        cmSuccess = true;
      } catch (err) {
        console.error('Falha de sincronização de Períodos Encerrados:', err);
      }

      // 13. Igrejas (Estrutura Institucional)
      let remoteFiliais: Filial[] = [];
      let remoteFiliaisSuccess = false;
      try {
        remoteFiliais = await databaseService.getIgrejas();
        remoteFiliaisSuccess = true;
      } catch (err) {
        console.error('Falha de sincronização de Igrejas/Congregações (Erro 400 esperado se colunas ausentes):', err);
      }

      // 14. Saldos Iniciais Certificados (SSOT: public.saldos_iniciais_certificados)
      try {
        await databaseService.getSaldosIniciaisCertificados();
      } catch (err) {
        console.warn('Falha de sincronização de Saldos Iniciais Certificados:', err);
      }

      // --- PUBLICAÇÃO INDEPENDENTE DE ESTADOS APÓS SUCESSO DE CADA LEITURA ---
      if (rSuccess) {
        setReceitas(r);
      }
      if (dSuccess) {
        setDespesas(isSupabaseConfigured ? d : reconciliarDespesasCanonicas(d));
      }
      if (cpSuccess) {
        setContasPagar(cp);
      }
      if (dizSuccess) {
        setDizimistas(prev => (diz.length === 0 && prev.length > 0) ? prev : diz);
      }
      if (prSuccess) {
        setPrestacoes(pr);
      }
      if (logsSuccess) {
        setAuditoriaLogs(logs);
      }
      if (oSuccess) {
        setOrcamentos(o);
      }
      if (txsSuccess) {
        setTransacoesBancarias(txs.length > 0 ? txs : initialTransacoesBancarias);
      }
      if (pat !== null) {
        setPatrimonios(pat);
      }
      if (tfSuccess) {
        setTransferenciasEmergenciais(tf);
      }
      if (aberturasSuccess) {
        if (aberturasSync && aberturasSync.length > 0) {
          setAberturas(aberturasSync);
        }
        setIsHydratingAberturas(false);
      } else {
        setIsHydratingAberturas(false);
      }
      if (cmSuccess) {
        setClosedMonths(cm);
      }
      if (remoteFiliaisSuccess) {
        if (remoteFiliais && remoteFiliais.length > 0) {
          setFiliaisList(remoteFiliais);
          const updatedCurrent = remoteFiliais.find(f => f.id === currentFilial.id);
          if (updatedCurrent) {
            setCurrentFilial(updatedCurrent);
          }
        }
      }

      // Determinação do status de sincronização global
      if (rSuccess && dSuccess) {
        const isFallbackActive = (r as any).isOfflineFallback || (d as any).isOfflineFallback;
        if (isFallbackActive && isSupabaseConfigured) {
          setIsCloudSyncError(true);
        } else {
          setIsCloudSyncError(false);
        }
      }

      // Sincronização da Competência Operacional por Unidade
      if (rSuccess && dSuccess && prSuccess) {
        const datasAtividadeUnidade: string[] = [
          ...r.filter(x => x.filialId === currentFilial.id && !x.cancelado).map(x => x.data),
          ...d.filter(x => x.filialId === currentFilial.id && !x.cancelado).map(x => x.data),
          ...pr.filter(x => x.filialId === currentFilial.id).map(x => x.mesReferencia)
        ].filter(Boolean);

        try {
          sincronizarCompetenciaUnidade(currentFilial.id, datasAtividadeUnidade);
        } catch (syncCompErr) {
          console.warn('Falha na sincronização de competência da unidade:', syncCompErr);
        }
      }

      // [SYNC AUDITORIA] Diagnóstico de integralidade do pipeline (mantendo os logs ativos para auditoria)
      try {
        const filial10SeptemberReceitas = r.filter(x => x.filialId === 'FILIAL_10' && (x.data || '').startsWith('2026-09'));
        const totalFilial10September = filial10SeptemberReceitas.reduce((sum, item) => sum + (item.valor || 0), 0);
        console.log('[SYNC AUDITORIA] INFORMAÇÕES DE PIPELINE DE RECEITAS');
        console.log('[SYNC AUDITORIA] Fonte receitas:', (r as any).isOfflineFallback ? 'LOCAL CACHE' : 'SUPABASE');
        console.log('[SYNC AUDITORIA] Sabor sucesso receitas:', rSuccess);
        console.log('[SYNC AUDITORIA] Quantidade receitas carregadas:', r.length);
        console.log('[SYNC AUDITORIA] Quantidade FILIAL_10 setembro:', filial10SeptemberReceitas.length);
        console.log('[SYNC AUDITORIA] Total FILIAL_10 setembro:', totalFilial10September);
        console.log('[SYNC AUDITORIA] Sabor sucesso aberturas:', aberturasSuccess);
      } catch (audErr) {
        console.warn('Falha ao gerar logs de auditoria:', audErr);
      }
    };

    syncData();
    const unsubscribe = subscribeToDatabaseChanges(syncData);

    let authUnsub: (() => void) | undefined = undefined;
    if (isSupabaseConfigured && supabase?.auth) {
      const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
        if (session && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED')) {
          syncData();
        }
      });
      authUnsub = () => authListener?.subscription?.unsubscribe();
    }

    return () => {
      unsubscribe();
      if (authUnsub) authUnsub();
    };
  }, [currentUser?.role, currentFilial.id]);

  // --- 2.1 Supabase Authentication State Observer ---
  useEffect(() => {
    // Detect password recovery redirect from URL hash/search
    const detectRecovery = () => {
      const hash = window.location.hash;
      const search = window.location.search;
      if (
        (hash && (hash.includes('type=recovery') || hash.includes('access_token='))) ||
        (search && search.includes('type=recovery'))
      ) {
        setIsResettingPassword(true);
      }
    };
    detectRecovery();

    if (!isSupabaseConfigured || !supabase?.auth) return;

    // Check current session via canonical resolution (HML-SEC-IDENTITY-002 / HML-PROD-FIX-001 / HML-COR-AUTH-BRIDGE-003)
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (session?.user) {
        let canonicalUser = await databaseService.getUsuarioByAuthUid(session.user.id);
        if (!canonicalUser && session.user.email) {
          const matched = listUsers.find(u => u.email?.toLowerCase() === session.user.email?.toLowerCase());
          if (matched) {
            canonicalUser = { ...matched, id: session.user.id };
          }
        }

        if (canonicalUser) {
          setCurrentUser(canonicalUser);
          localStorage.setItem('st_current_user', JSON.stringify(canonicalUser));
          const currentFiliais = await databaseService.getIgrejas();
          const alignedFilial = currentFiliais.find(f => f.id === canonicalUser.filialId) || listFiliais.find(f => f.id === canonicalUser.filialId) || listFiliais[0];
          setCurrentFilial(alignedFilial);
          localStorage.setItem('st_current_filial', JSON.stringify(alignedFilial));
          notifySubscribers();
        } else {
          setCurrentUser(null);
          localStorage.removeItem('st_current_user');
        }
      } else {
        // [HML-COR-AUTH-BRIDGE-003] Se Supabase esta configurado e nao ha sessao valida, invalida currentUser
        setCurrentUser(null);
        localStorage.removeItem('st_current_user');
      }
    }).catch(err => {
      console.warn('⚠️ Supabase auth session check skipped:', err);
    });

    const { data: authData } = supabase.auth.onAuthStateChange(async (event, session) => {
      if ((event as string) === 'PASSWORD_RECOVERY' || (event as string) === 'PASSWORD_RESET') {
        setIsResettingPassword(true);
        return;
      }

      if (session?.user) {
        let canonicalUser = await databaseService.getUsuarioByAuthUid(session.user.id);
        if (!canonicalUser && session.user.email) {
          const matched = listUsers.find(u => u.email?.toLowerCase() === session.user.email?.toLowerCase());
          if (matched) {
            canonicalUser = { ...matched, id: session.user.id };
          }
        }

        if (canonicalUser) {
          setCurrentUser(canonicalUser);
          localStorage.setItem('st_current_user', JSON.stringify(canonicalUser));
          const currentFiliais = await databaseService.getIgrejas();
          const alignedFilial = currentFiliais.find(f => f.id === canonicalUser.filialId) || listFiliais.find(f => f.id === canonicalUser.filialId) || listFiliais[0];
          setCurrentFilial(alignedFilial);
          localStorage.setItem('st_current_filial', JSON.stringify(alignedFilial));
          notifySubscribers();
        } else {
          setCurrentUser(null);
          localStorage.removeItem('st_current_user');
        }
      } else if (event === 'SIGNED_OUT' || !session) {
        setCurrentUser(null);
        localStorage.removeItem('st_current_user');
      }
    });

    return () => authData?.subscription?.unsubscribe();
  }, []);

  // --- 3. Master Log Helper ---
  const addAuditLog = async (actionDesc: string) => {
    if (!currentUser) return;
    const now = new Date();
    const newLog: Omit<AuditoriaLog, 'id'> = {
      usuario: currentUser.name,
      role: currentUser.role,
      data: now.toISOString().split('T')[0],
      hora: now.toLocaleTimeString('pt-BR'),
      ip: '192.168.1.' + Math.floor(Math.random() * 254 + 2),
      acao: actionDesc,
    };
    await databaseService.addAuditoriaLog(newLog);
  };

  const handleLoginSuccess = (user: User, filial: Filial) => {
    setCurrentUser(user);
    setCurrentFilial(filial);
    localStorage.setItem('st_current_user', JSON.stringify(user));
    localStorage.setItem('st_current_filial', JSON.stringify(filial));
    
    // Seleção pura e testada da aba inicial; permissões continuam aplicadas pelos guards existentes.
    setActiveTab(getPostLoginTab(user.role, filial.id, portalMode));

    // Log immediate login audit trail
    const now = new Date();
    const newLog: Omit<AuditoriaLog, 'id'> = {
      usuario: user.name,
      role: user.role,
      data: now.toISOString().split('T')[0],
      hora: now.toLocaleTimeString('pt-BR'),
      ip: '127.0.0.1',
      acao: `Usuário autenticado com sucesso no sistema. Unidade ativa de sessão: ${filial.name}`
    };
    databaseService.addAuditoriaLog(newLog);
  };

  const executeLogout = async () => {
    setIsPendingSyncLogoutModalOpen(false);
    if (isSupabaseConfigured && supabase?.auth) {
      try {
        await supabase.auth.signOut();
      } catch (e) {
        console.warn('Erro ao deslogar do Supabase:', e);
      }
    }
    setCurrentUser(null);
    localStorage.removeItem('st_current_user');
    localStorage.removeItem('st_current_filial');
  };

  const handleLogout = async () => {
    const pendingCount = syncService.getPendingQueueCount();
    if (pendingCount > 0) {
      setIsPendingSyncLogoutModalOpen(true);
      return;
    }
    await executeLogout();
  };

  // --- 4. User Simulation Changer ---
  const handleUserChange = async (newUser: User) => {
    setCurrentUser(newUser);
    // Auto-align filial focus
    const alignedFilial = (filiaisList && filiaisList.length > 0 ? filiaisList.find(f => f.id === newUser.filialId) : undefined) || listFiliais.find(f => f.id === newUser.filialId) || listFiliais[0];
    setCurrentFilial(alignedFilial);
    
    // Auto-land local treasurer or congregation portal in tesouraria-facil
    if (newUser.role === 'TESOUREIRO' || newUser.role === 'SEGUNDO_TESOUREIRO' || newUser.role === 'DIRIGENTE_LOCAL' || alignedFilial.id !== 'SEDE' || portalMode === 'filial') {
      setActiveTab('tesouraria-facil');
    } else {
      setActiveTab('dashboard');
    }

    // Log action
    const now = new Date();
    const newLog: Omit<AuditoriaLog, 'id'> = {
      usuario: newUser.name,
      role: newUser.role,
      data: now.toISOString().split('T')[0],
      hora: now.toLocaleTimeString('pt-BR'),
      ip: '192.168.1.1',
      acao: `Efetuou login via Simulador de Perfil. Unidade padrão: ${alignedFilial.name}`,
    };
    await databaseService.addAuditoriaLog(newLog);
  };

  const handleFilialChange = (filialId: string) => {
    const selected = (filiaisList && filiaisList.length > 0 ? filiaisList.find(f => f.id === filialId) : undefined) || listFiliais.find(f => f.id === filialId);
    if (selected) {
      setCurrentFilial(selected);
      addAuditLog(`Alterou visualização ativa do painel para: ${selected.name}`);
    }
  };

  const toggleTheme = () => {
    setTheme(prev => prev === 'light' ? 'dark' : 'light');
  };

  // --- 5. Ledger Mutator Logics ---

  // REVENUES
  const handleAddReceita = async (newRec: Omit<Receita, 'id' | 'criadoEm' | 'criadoPor'>) => {
    const createdRec = await databaseService.addReceita({
      ...newRec,
      criadoPor: currentUser.name
    } as any);

    if (isEffectiveOffline) {
      try {
        await syncService.enqueueOfflineItem('RECEITA', createdRec);
      } catch {
        // A receita já foi gravada localmente. Evitar retry cego que geraria novo ID/registro.
        const partialError = new Error('A receita foi criada localmente, mas falhou ao entrar na fila de sincronização. NÃO repita o lançamento. Interrompa novos lançamentos offline e solicite reconciliação antes de continuar.');
        (partialError as Error & { receitaPersistida?: boolean }).receitaPersistida = true;
        throw partialError;
      }
    }

    try {
      await addAuditLog(
        `${isEffectiveOffline ? 'Guardou lançamento offline provisório de receita' : 'Lançou receita'}: ${newRec.categoria} - R$ ${newRec.valor.toFixed(2)} (${newRec.descricao})`
      );
    } catch {
      // A persistência principal (e a fila offline, quando aplicável) já ocorreu.
      // Sinalizar sucesso parcial para a UI não oferecer uma repetição que duplique o lançamento.
      const partialError = new Error('A receita foi salva, mas falhou o registro de auditoria. NÃO repita o lançamento. Solicite a verificação da trilha de auditoria antes de prosseguir.');
      (partialError as Error & { receitaPersistida?: boolean }).receitaPersistida = true;
      throw partialError;
    }
  };

  // EXPENSES
  const handleAddDespesa = async (newDesp: Omit<Despesa, 'id' | 'criadoEm' | 'criadoPor'>): Promise<Despesa | undefined> => {
    const created = await databaseService.addDespesa({
      ...newDesp,
      criadoPor: currentUser.name
    } as any);

    if (isEffectiveOffline) {
      await syncService.enqueueOfflineItem('DESPESA', created);
      await addAuditLog(`Guardou lançamento offline provisório de despesa: ${newDesp.categoria} - R$ ${newDesp.valor.toFixed(2)} (${newDesp.descricao})`);
    } else {
      await addAuditLog(`Lançou despesa: ${newDesp.categoria} - R$ ${newDesp.valor.toFixed(2)} (${newDesp.descricao})`);
    }
    return created;
  };

  // TITHING MEMBERS
  const handleAddDizimista = async (newDiz: Omit<Dizimista, 'id' | 'criadoEm'>): Promise<Dizimista> => {
    const created = await databaseService.addDizimista(newDiz as any);
    setDizimistas(prev => [created, ...prev.filter(d => d.id !== created.id)]);
    await addAuditLog(`Cadastrou novo dizimista: ${newDiz.nomeCompleto}`);
    return created;
  };

  // ACCOUNTS PAYABLE & BILL BAILOUT (Baixar conta)
  const handleAddContaPagar = async (newConta: Omit<ContaPagar, 'id' | 'pagoEm' | 'criadoEm'>) => {
    await databaseService.addContaPagar(newConta as any);
    await addAuditLog(`Agendou conta a pagar: ${newConta.fornecedor} (${newConta.categoria}) - R$ ${newConta.valor.toFixed(2)}`);
  };

  // Mark bill as PAID and write corresponding Expense in cash book with explicit custody (E-007)
  const handlePayConta = async (contaId: string, dataPagamento: string, formaPagamento?: string, meioFinanceiro?: MeioFinanceiro) => {
    const targetBill = contasPagar.find(c => c.id === contaId);
    if (targetBill) {
      // Prevenir duplicidade se a conta já estiver com status Pago (Idempotência SSOT)
      if (targetBill.situacao === 'Pago') {
        console.warn(`[handlePayConta] Conta ${contaId} já quitada. Ignorando pagamento duplicado.`);
        return;
      }

      await databaseService.updateContaPagar(contaId, {
        situacao: 'Pago',
        pagoEm: dataPagamento
      });

      const resolvedForma = formaPagamento || targetBill.formaPagamento || 'PIX';
      const resolvedMeio: MeioFinanceiro = meioFinanceiro || targetBill.meioPagamento || sugerirMeioFinanceiro(resolvedForma);

      // Auto-launch a corresponding expense in despesas ledger with explicit custody info
      const newExp: Omit<Despesa, 'id'> = {
        data: dataPagamento,
        filialId: targetBill.filialId,
        categoria: targetBill.categoria,
        subcategoria: 'Baixa de Contas a Pagar',
        centroCusto: 'Operacional',
        descricao: `[Baixa Automática] ${targetBill.descricao || ('Pagamento a ' + targetBill.fornecedor)}`,
        fornecedor: targetBill.fornecedor,
        valor: targetBill.valor,
        formaPagamento: resolvedForma as any,
        meioFinanceiro: resolvedMeio,
        comprovanteNome: targetBill.comprovanteNome || undefined,
        comprovanteUrl: targetBill.comprovanteUrl || undefined,
        comprovantePath: targetBill.comprovantePath || undefined,
        comprovanteTipo: targetBill.comprovanteUrl || targetBill.comprovantePath ? 'DIGITAL' : 'NENHUM',
        comprovanteEstado: targetBill.comprovanteUrl || targetBill.comprovantePath ? 'DIGITAL' : 'AUSENTE',
        responsavel: currentUser.name,
        observacoes: `Liquidação integrada de agendamento criado em ${targetBill.criadoEm} [Origem: ${resolvedMeio === 'CONTA_BANCARIA' ? 'Conta Bancária/PIX' : 'Caixa Físico'}]`,
        criadoEm: new Date().toISOString(),
        criadoPor: currentUser.name,
        status: 'Efetivado'
      };

      await databaseService.addDespesa(newExp);
      await addAuditLog(`Efetivou pagamento de conta a pagar: ${targetBill.fornecedor} - R$ ${targetBill.valor.toFixed(2)} (${resolvedMeio === 'CONTA_BANCARIA' ? 'Conta Bancária/PIX' : 'Caixa Físico'})`);
    }
  };

  // FILIAL CLOSINGS (Prestações de Conta - HML-SED-016: Submissão Orquestrada Canônica)
  const handleAddPrestacao = async (newPr: Omit<PrestacaoContas, 'id' | 'status' | 'enviadoEm' | 'enviadoPor'>) => {
    const { prestacao, fechamento } = await databaseService.submeterPrestacaoComFechamento({
      filialId: newPr.filialId,
      mesReferencia: newPr.mesReferencia,
      enviadoPor: currentUser.name || currentUser.email || 'Tesoureiro',
      observacoes: newPr.observacoes
    });
    setPrestacoes(prev => [prestacao, ...prev.filter(p => !(p.filialId === prestacao.filialId && p.mesReferencia === prestacao.mesReferencia))]);
    await addAuditLog(`Enviou prestação de contas mensal com fechamento canônico (v${fechamento.versao}, Hash: ${fechamento.hashIntegridade}). Competência: ${newPr.mesReferencia}`);
  };

  // Sede Approves or Rejects a monthly closing
  const handleApprovePrestacao = async (id: string, action: 'Aprovado' | 'Rejeitado', observacoes?: string) => {
    let target = prestacoes.find(p => p.id === id);
    if (!target) {
      const all = await databaseService.getPrestacoes();
      target = all.find(p => p.id === id);
    }
    if (target) {
      if (action === 'Aprovado') {
        const isCiencia = Boolean(target.vistoDirigenteLocal || target.governancaDirigente?.cienciaStatus === 'Ciência Concedida');
        if (!isCiencia) {
          alert('Homologação bloqueada: aguarde a Ciência do Dirigente Local.');
          return;
        }

        try {
          const homologada = await databaseService.homologarPrestacaoSede(
            id,
            currentUser.name || 'Tesoureiro Sede',
            observacoes || target.observacoes
          );
          if (homologada) {
            setPrestacoes(prev => prev.map(p => p.id === id ? homologada : p));
          }
          await addAuditLog(`Auditoria da Sede: Aprovou e homologou as contas de ${target.filialId} para o mês ${target.mesReferencia}`);
        } catch (err: any) {
          alert(err.message || 'Falha ao homologar prestação pela Sede.');
          return;
        }
      } else {
        await databaseService.updatePrestacao(id, {
          status: 'Rejeitado',
          situacao: 'Em elaboração',
          analisadoEm: new Date().toISOString().split('T')[0],
          analisadoPor: currentUser.name,
          observacoes: observacoes || target.observacoes
        });
        setPrestacoes(prev => prev.map(p => p.id === id ? { ...p, status: 'Rejeitado', situacao: 'Em elaboração' } : p));
        await addAuditLog(`Auditoria da Sede: Rejeitou as contas de ${target.filialId} para o mês ${target.mesReferencia}`);
      }
    }
  };

  const handleUpdatePrestacao = async (id: string, partial: Partial<PrestacaoContas>) => {
    await databaseService.updatePrestacao(id, partial);
    setPrestacoes(prev => prev.map(p => p.id === id ? { ...p, ...partial } : p));
  };

  // Sede/Pastor Approves or Rejects an expense
  const handleApproveDespesa = async (id: string, action: 'Aprovado' | 'Rejeitado', motivo?: string) => {
    console.log("Aprovar/Recusar clicado", id, action, motivo);
    console.log("Usuário atual", currentUser);
    console.log("Filial atual", currentFilial);
    console.log("Permissão", currentUser?.role);

    const target = despesas.find(d => d.id === id);
    if (!target) {
      console.error("Despesa não encontrada para atualização:", id);
      return;
    }

    try {
      const formattedDate = new Date().toLocaleString('pt-BR');
      const actionLabel = action === 'Aprovado' ? 'Aprovado' : 'Rejeitado';
      const finalStatus = action === 'Aprovado' ? 'Aprovado' : 'Rejeitado';

      const updates: Partial<Despesa> = {
        status: finalStatus,
        motivoRecusa: motivo || target.motivoRecusa || '',
        observacoes: `${target.observacoes || ''}\n[${actionLabel} por ${currentUser.name} (${currentUser.role}) da filial ${currentUser.filialId} em ${formattedDate}]`.trim()
      };

      const response = await databaseService.updateDespesa(id, updates);
      console.log("Resultado update", response);

      await addAuditLog(`Auditoria de Despesa: ${actionLabel === 'Aprovado' ? 'Aprovou' : 'Recusou'} a despesa "${target.descricao}" no valor de R$ ${target.valor.toFixed(2)} da filial ${target.filialId}.`);
    } catch (error) {
      console.error("Erro ao aprovar/rejeitar despesa:", error);
    }
  };

  const handleSaveOrcamento = async (item: OrcamentoAnual) => {
    await databaseService.saveOrcamento(item);
    await addAuditLog(`Atualizou orçamento anual de ${item.filialId === 'all' || item.filialId === 'SEDE' ? 'Sede' : item.filialId} para o ano ${item.ano}`);
  };

  const handleUpdateTransacao = async (id: string, updates: Partial<TransacaoBancaria>) => {
    await databaseService.updateTransacaoBancaria(id, updates, currentFilial.id);
  };

  const handleSaveTransacoes = async (items: TransacaoBancaria[]) => {
    await databaseService.saveTransacoesBancarias(items, currentFilial.id);
  };

  const handleSavePeriodoEncerramento = async (periodo: string) => {
    const updated = await databaseService.savePeriodoEncerramento(currentFilial.id, periodo, currentUser.name);
    setClosedMonths(updated);
    await addAuditLog(`Efetuou Fechamento Fiscal Mensal ("Encerrar Mês") para o período ${periodo} - Unidade: ${currentFilial.id === 'all' ? 'Consolidado' : currentFilial.id}. Assinatura eletrônica homologada.`);
  };

  // PATRIMÔNIOS ESSENCIAIS MVP
  const handleAddPatrimonio = async (newPat: Omit<Patrimonio, 'id' | 'codigoPatrimonial' | 'criadoEm'>, fotoFile?: File) => {
    const item = await databaseService.addPatrimonio(newPat, fotoFile);
    setPatrimonios(prev => [item, ...prev.filter(p => p.id !== item.id)]);
    return item;
  };

  const handleUpdatePatrimonio = async (id: string, updates: Partial<Patrimonio>) => {
    const updated = await databaseService.updatePatrimonio(id, updates);

    setPatrimonios(prev =>
      prev.map(p =>
        p.id === id
          ? { ...p, ...(updated || updates) }
          : p
      )
    );
  };

  const handleDeletePatrimonio = async (id: string) => {
    await databaseService.deletePatrimonio(id);
  };


  // --- 6. Indicators & Alerts for Header ---
  if (isResettingPassword) {
    return (
      <ResetPassword 
        onSuccess={() => {
          setIsResettingPassword(false);
          handleLogout();
        }}
        onCancel={() => {
          setIsResettingPassword(false);
        }}
      />
    );
  }

  if (!currentUser) {
    return (
      <Login 
        onLoginSuccess={handleLoginSuccess} 
        onShowRecovery={() => setIsResettingPassword(true)} 
        portalMode={portalMode}
        onPortalModeChange={handlePortalModeChange}
      />
    );
  }

  const todayStr = new Date().toISOString().split('T')[0]; // Data atual dinâmica em tempo real
  const isExecutiveUser = currentUser.role === 'ADMIN' || currentUser.role === 'ADMIN_GERAL' || currentUser.role === 'PASTOR' || ((currentUser.role === 'TESOUREIRO' || currentUser.role === 'SEGUNDO_TESOUREIRO') && currentUser.filialId === 'SEDE');

  const pendingBillsCount = contasPagar.filter(c => {
    if (c.situacao !== 'Pendente') return false;
    if (!isExecutiveUser && c.filialId !== currentUser.filialId) return false;
    const daysDiff = Math.ceil((new Date(c.vencimento).getTime() - new Date(todayStr).getTime()) / (1000 * 60 * 60 * 24));
    // Overdue or due in less than 3 days
    return daysDiff <= 3;
  }).length;

  const pendingReportsCount = prestacoes.filter(p => {
    if (!isExecutiveUser && p.filialId !== currentUser.filialId) return false;
    const situacao = getSituacaoPrestacao(p);
    if (isExecutiveUser) {
      return situacao === 'Enviada' || situacao === 'Em análise' || situacao === 'Homologada pelo Dirigente';
    } else {
      return situacao === 'Rejeitada / Devolvida' || situacao === 'Reaberta';
    }
  }).length;

  const targetFilialId = (currentUser.role === 'TESOUREIRO' || currentUser.role === 'SEGUNDO_TESOUREIRO' || currentUser.role === 'DIRIGENTE_LOCAL')
    ? currentUser.filialId
    : (portalMode === 'filial' && currentFilial?.id)
      ? currentFilial.id
      : 'SEDE';

  const pendingReceiptsCount = despesas.filter(d => {
    if (d.cancelado) return false;
    if (d.filialId !== targetFilialId) return false;
    const isFisico = d.comprovanteEstado === 'FISICO' || d.comprovanteTipo === 'FISICO_ENVELOPE';
    const isValidado = d.comprovanteEstado === 'VALIDADO';
    const isEmConferencia = d.comprovanteEstado === 'EM_CONFERENCIA';
    const hasAttachment = Boolean(d.comprovanteUrl || d.comprovantePath);
    return !isFisico && !isValidado && !isEmConferencia && !hasAttachment;
  }).length;

  const pendingTransferenciasCount = transferenciasEmergenciais.filter(t => {
    if (isExecutiveUser) {
      return t.status === 'SOLICITADA_FILIAL';
    } else {
      return t.filialOrigemId === currentUser.filialId && (t.status === 'SOLICITADA_SEDE' || t.status === 'APROVADA_SEDE');
    }
  }).length;

  const isFilialExperience = (currentUser?.role === 'TESOUREIRO' || currentUser?.role === 'DIRIGENTE_LOCAL') && currentUser?.filialId !== 'SEDE';

  const handleHeaderNavigateTab = (tab: string) => {
    if (isFilialExperience) {
      setActiveTab('tesouraria-facil');
      if (tab === 'prestacoes') {
        setLocalModalTrigger('PRESTACAO');
      } else if (tab === 'despesas') {
        setLocalModalTrigger('COMPROVANTES');
      } else if (tab === 'contas-pagar') {
        setLocalModalTrigger('CONTAS_PAGAR');
      } else if (tab === 'caixas') {
        setLocalModalTrigger('TRANSFERENCIA_EMERGENCIAL');
      } else if (tab === 'receitas') {
        setLocalModalTrigger('RECEBER');
      } else if (tab === 'patrimonio') {
        setLocalModalTrigger('PATRIMONIO');
      } else {
        setLocalModalTrigger(null);
      }
    } else {
      setActiveTab(tab as TabId);
    }
  };

  return (
    <div className={`min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-800 dark:text-slate-100 flex flex-col transition-colors duration-200 ${
      portalMode === 'filial' ? 'border-t-4 border-t-emerald-500' : portalMode === 'producao' ? 'border-t-4 border-t-purple-600' : 'border-t-4 border-t-blue-600'
    }`}>
      
      {/* Header element */}
      <Header 
        currentUser={currentUser} 
        onUserChange={handleUserChange}
        currentFilial={currentFilial} 
        onFilialChange={handleFilialChange}
        filiais={filiaisList}
        theme={theme}
        toggleTheme={toggleTheme}
        pendingBillsCount={pendingBillsCount}
        pendingReportsCount={pendingReportsCount}
        pendingReceiptsCount={pendingReceiptsCount}
        pendingTransferenciasCount={pendingTransferenciasCount}
        onLogout={handleLogout}
        isSimulatedOffline={isSimulatedOffline}
        setIsSimulatedOffline={setIsSimulatedOffline}
        isEffectiveOffline={isEffectiveOffline}
        onNavigateTab={handleHeaderNavigateTab}
        onOpenComprovantes={() => {
          setActiveTab('tesouraria-facil');
          setLocalModalTrigger('COMPROVANTES');
        }}
        onOpenTransferencias={() => {
          if (isFilialExperience) {
            setActiveTab('tesouraria-facil');
            setLocalModalTrigger('TRANSFERENCIA_EMERGENCIAL');
          } else {
            setActiveTab('caixas');
          }
        }}
        portalMode={portalMode}
      />

      <div className="flex-1 flex flex-col md:flex-row max-w-8xl w-full mx-auto">
        {/* Sidebar Nav menu */}
        <Sidebar 
          activeTab={activeTab} 
          setActiveTab={setActiveTab} 
          currentUser={currentUser} 
          onChangePasswordClick={() => setIsChangePasswordOpen(true)}
        />

        {/* Primary Screen Area */}
        <main className="flex-1 p-4 md:p-8 pb-32 sm:pb-36 md:pb-8 space-y-6 overflow-hidden w-full max-w-full">
          
          {/* Alerta de Navegação Cruzada entre Portais (Cenário 5) */}
          {crossPortalAlert && (
            <div className="p-4 rounded-2xl bg-indigo-500/10 dark:bg-indigo-950/40 border border-indigo-500/30 text-indigo-900 dark:text-indigo-200 text-xs flex items-center justify-between gap-3 shadow-md animate-fade-in" id="cross-portal-alert">
              <div className="flex items-center gap-2.5 font-bold">
                <ShieldAlert className="h-5 w-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>{crossPortalAlert}</span>
              </div>
              <button 
                onClick={() => setCrossPortalAlert(null)}
                className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-black rounded-xl text-xs transition cursor-pointer shrink-0 shadow-2xs"
              >
                Entendido
              </button>
            </div>
          )}
          
          {/* Service Worker Update Notification */}
          {swUpdateAvailable && (
            <div className="p-3 bg-indigo-600 text-white text-xs font-bold flex items-center justify-between px-4 sm:px-6 shadow-md rounded-2xl border border-indigo-500 animate-bounce" id="sw-update-notification">
              <div className="flex items-center gap-2">
                <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-400 animate-ping" />
                <span>Nova versão do ERP AD Brás PB disponível (v{CONFIG_INSTITUCIONAL.versaoSistema}.0).</span>
              </div>
              <button
                onClick={() => window.location.reload()}
                className="px-3.5 py-1 bg-white hover:bg-slate-100 text-indigo-800 rounded-xl text-xs font-black cursor-pointer shadow-xs transition"
              >
                Atualizar agora
              </button>
            </div>
          )}

          {isCloudSyncError && !isEffectiveOffline && (
            <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-950 dark:text-rose-200 text-xs flex items-center justify-between gap-3 shadow-md animate-fade-in" id="global-cloud-sync-error-bar">
              <div className="flex items-center gap-2.5 font-bold">
                <ShieldAlert className="h-5 w-5 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>⚠️ Sistema aguardando sincronização com banco oficial.</span>
              </div>
              <span className="text-[10px] text-rose-600 dark:text-rose-400 font-bold px-2 py-0.5 bg-rose-200 dark:bg-rose-950/60 rounded-md">
                Utilizando cache local temporário
              </span>
            </div>
          )}

          {isEffectiveOffline && (
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs flex flex-col justify-between gap-3 shadow-xs" id="global-offline-warning-bar">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start sm:items-center gap-3">
                  <span className="flex h-3 w-3 rounded-full bg-amber-500 shrink-0 mt-0.5 sm:mt-0 animate-pulse" />
                  <div>
                    <p className="font-extrabold text-xs text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                      <span>🟠 Funcionando Localmente</span>
                      {isSimulatedOffline && (
                        <span className="text-[9px] font-bold px-2 py-0.5 rounded-md bg-amber-200 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200">
                          (Modo Teste)
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">
                      Os lançamentos estão sendo armazenados neste dispositivo e serão enviados automaticamente para a Sede quando a conexão for restabelecida.
                    </p>
                  </div>
                </div>
                {isSimulatedOffline && (
                  <button 
                    onClick={() => {
                      syncService.setSimulatedOffline(false, currentUser, currentFilial.id);
                      setIsSimulatedOffline(false);
                    }} 
                    className="text-[10px] font-extrabold bg-amber-600 hover:bg-amber-700 text-white px-3.5 py-1.5 rounded-xl transition shrink-0 uppercase tracking-wider shadow-xs cursor-pointer self-start sm:self-auto"
                  >
                    Reconectar à Sede
                  </button>
                )}
              </div>

              {/* Selos de proteção que reduzem dúvidas e chamados no suporte */}
              <div className="pt-2 border-t border-amber-500/20 flex flex-wrap items-center gap-3 text-[10px] text-amber-800 dark:text-amber-300 font-extrabold">
                <span className="flex items-center gap-1">✓ Nenhum lançamento será perdido</span>
                <span className="opacity-40">•</span>
                <span className="flex items-center gap-1">✓ Dados protegidos e salvos neste dispositivo</span>
              </div>
            </div>
          )}

          {/* Tab Route Router */}
          {activeTab === 'tesouraria-facil' && (
            <>
            <TesourariaFacil2 
              currentUser={currentUser}
              currentFilial={currentFilial}
              filiais={filiaisList}
              receitas={receitas}
              despesas={despesas}
              contasPagar={contasPagar}
              prestacoes={prestacoes}
              patrimonios={patrimonios}
              dizimistas={dizimistas}
              aberturas={aberturas}
              isHydratingAberturas={isHydratingAberturas}
              initialModal={localModalTrigger}
              onModalChange={(modal) => {
                if (modal === null) {
                  setLocalModalTrigger(null);
                }
              }}
              onAddReceita={handleAddReceita}
              onAddDespesa={handleAddDespesa}
              onAddContaPagar={handleAddContaPagar}
              onAddDizimista={handleAddDizimista}
              onPayContaPagar={async (id) => {
                await databaseService.updateContaPagar(id, {
                  situacao: 'Pago',
                  pagoEm: new Date().toISOString().split('T')[0]
                });
                await addAuditLog(`Quitação de conta a pagar efetuada: ID ${id}`);
              }}
              onAddPrestacao={handleAddPrestacao}
              onAddPatrimonio={handleAddPatrimonio}
              onUpdatePatrimonio={handleUpdatePatrimonio}
              onSwitchToErpCompleto={() => setActiveTab('dashboard')}
              onNavigateTab={(tab) => setActiveTab(tab as TabId)}
            />
            </>
          )}

          {activeTab === 'dashboard' && (
            currentUser.role === 'ADMIN' || currentUser.role === 'PASTOR' || (currentUser.role === 'TESOUREIRO' && currentUser.filialId === 'SEDE') ? (
              currentFilial.id === 'SEDE' ? (
                <DashboardSede 
                  receitas={receitas} 
                  despesas={despesas} 
                  contasPagar={contasPagar} 
                  prestacoes={prestacoes}
                  patrimonios={patrimonios}
                  filiais={filiaisList}
                  onNavigateToTesourariaFacil={(modal?: string) => {
                    setActiveTab('tesouraria-facil');
                    if (modal) {
                      setLocalModalTrigger(modal as any);
                    }
                  }}
                />
              ) : (
                <DashboardFilial 
                  filial={currentFilial}
                  receitas={receitas} 
                  despesas={despesas} 
                  contasPagar={contasPagar} 
                  prestacoes={prestacoes}
                  patrimonios={patrimonios}
                />
              )
            ) : (
              <DashboardFilial 
                filial={currentFilial}
                receitas={receitas} 
                despesas={despesas} 
                contasPagar={contasPagar} 
                prestacoes={prestacoes}
                patrimonios={patrimonios}
              />
            )
          )}

          {activeTab === 'caixas' && (
            <ControleCaixaFisico 
              currentUser={currentUser}
              currentFilial={currentFilial}
              addAuditLog={addAuditLog}
            />
          )}

          {activeTab === 'receitas' && (
            <ReceitasList 
              receitas={receitas} 
              onAddReceita={handleAddReceita}
              currentUser={currentUser}
              currentFilial={currentFilial}
              dizimistas={dizimistas}
              portalMode={portalMode}
              filiais={filiaisList}
            />
          )}

          {activeTab === 'retificacoes' && currentUser.filialId === 'SEDE' && ['TESOUREIRO', 'PASTOR'].includes(currentUser.role) && (
            <PainelHomologacaoRetificacoes
              currentUser={currentUser}
              onRetificacaoProcessada={() => notifySubscribers()}
            />
          )}

          {activeTab === 'despesas' && (
            <DespesasList 
              despesas={despesas} 
              onAddDespesa={handleAddDespesa}
              currentUser={currentUser}
              currentFilial={currentFilial}
              onApproveDespesa={handleApproveDespesa}
              portalMode={portalMode}
              filiais={filiaisList}
            />
          )}

          {activeTab === 'dizimistas' && (
            <DizimistasList 
              dizimistas={dizimistas} 
              isLoading={isHydratingDizimistas}
              onAddDizimista={handleAddDizimista}
              receitas={receitas}
              onAddReceita={handleAddReceita}
              currentUser={currentUser}
              currentFilial={currentFilial}
              portalMode={portalMode}
              filiais={filiaisList}
            />
          )}

          {activeTab === 'contas-pagar' && (
            <ContasPagarList 
              contasPagar={contasPagar} 
              onAddContaPagar={handleAddContaPagar}
              onPayConta={handlePayConta}
              currentUser={currentUser}
              currentFilial={currentFilial}
              portalMode={portalMode}
              filiais={filiaisList}
            />
          )}

          {activeTab === 'patrimonio' && (
            <PatrimonioList 
              patrimonios={patrimonios}
              isLoading={isHydratingPatrimonio}
              onAddPatrimonio={handleAddPatrimonio}
              onUpdatePatrimonio={handleUpdatePatrimonio}
              onDeletePatrimonio={handleDeletePatrimonio}
              currentUser={currentUser}
              currentFilial={currentFilial}
              addAuditLog={addAuditLog}
              auditoriaLogs={auditoriaLogs}
              portalMode={portalMode}
            />
          )}

          {activeTab === 'prestacoes' && (
            <PrestacoesList 
              prestacoes={prestacoes} 
              onAddPrestacao={handleAddPrestacao}
              onApprovePrestacao={handleApprovePrestacao}
              onUpdatePrestacao={handleUpdatePrestacao}
              currentUser={currentUser}
              currentFilial={currentFilial}
              receitas={receitas}
              despesas={despesas}
              portalMode={portalMode}
              filiais={filiaisList}
            />
          )}

          {activeTab === 'relatorios' && (
            <RelatoriosList 
              receitas={receitas} 
              despesas={despesas} 
              contasPagar={contasPagar}
              dizimistas={dizimistas}
              currentUser={currentUser}
              currentFilial={currentFilial}
              addAuditLog={addAuditLog}
              closedMonths={closedMonths}
              onSavePeriodoEncerramento={handleSavePeriodoEncerramento}
              patrimonios={patrimonios}
              prestacoes={prestacoes}
              auditoriaLogs={auditoriaLogs}
              filiais={filiaisList}
            />
          )}

          {activeTab === 'conciliacao' && (
            <ConciliacaoBancaria 
              receitas={receitas}
              despesas={despesas}
              onAddReceita={handleAddReceita}
              onAddDespesa={handleAddDespesa}
              currentUser={currentUser}
              currentFilial={currentFilial}
              transacoesBancarias={transacoesBancarias}
              onUpdateTransacao={handleUpdateTransacao}
              onSaveTransacoes={handleSaveTransacoes}
            />
          )}

          {activeTab === 'fluxo-projetado' && (
            <FluxoCaixaProjetado 
              receitas={receitas}
              despesas={despesas}
              contasPagar={contasPagar}
              currentUser={currentUser}
              currentFilial={currentFilial}
            />
          )}

          {activeTab === 'orcamento' && (
            <OrcamentoAnualView 
              currentUser={currentUser}
              currentFilial={currentFilial}
              despesas={despesas}
              orcamentos={orcamentos}
              onSaveOrcamento={handleSaveOrcamento}
            />
          )}

          {activeTab === 'projecao-ia' && (
            <ProjecaoPreditivaIA 
              receitas={receitas}
              despesas={despesas}
              currentUser={currentUser}
              currentFilial={currentFilial}
            />
          )}

          {activeTab === 'auditoria' && can(currentUser, Permission.AUDIT_VIEW) && (
            <AuditoriaList logs={auditoriaLogs} />
          )}

          {activeTab === 'usuarios' && can(currentUser, Permission.SETTINGS_USERS) && (
            <UsuariosManager currentUser={currentUser} />
          )}

          {activeTab === 'configuracoes' && can(currentUser, Permission.SETTINGS_INSTITUICAO) && (
            <ConfiguracoesInstitucional 
              config={instConfig}
              onSaveConfig={setInstConfig}
              filiais={filiaisList}
              onSaveFiliais={setFiliaisList}
              currentUser={currentUser}
              currentFilial={currentFilial}
            />
          )}

          {activeTab === 'supabase' && can(currentUser, Permission.SETTINGS_SUPABASE) && (
            <SupabaseExport />
          )}

          {activeTab === 'pwa' && can(currentUser, Permission.SETTINGS_SYSTEM) && (
            <PWAManager 
              receitas={receitas}
              despesas={despesas}
              contasPagar={contasPagar}
              currentUser={currentUser}
              currentFilial={currentFilial}
              isSimulatedOffline={isSimulatedOffline}
              setIsSimulatedOffline={setIsSimulatedOffline}
              onAddReceita={handleAddReceita}
              onAddDespesa={handleAddDespesa}
              isOnline={isOnline}
            />
          )}

        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (Banking Style) */}
      <div className="print:hidden md:hidden fixed bottom-0 left-0 right-0 h-16 bg-slate-900 border-t border-slate-800 text-slate-400 grid grid-cols-5 items-center justify-items-center px-2 z-40 pb-safe">
        {/* Tab 1: Início / Minha Tesouraria */}
        {(() => {
          const isLocalProfile = (currentUser?.role === 'TESOUREIRO' || currentUser?.role === 'DIRIGENTE_LOCAL') && currentUser?.filialId !== 'SEDE';
          return (
            <>
              <button 
                onClick={() => {
                  const isCongregationUser = isLocalProfile || currentFilial.id !== 'SEDE' || portalMode === 'filial';
                  setActiveTab(isCongregationUser ? 'tesouraria-facil' : 'dashboard');
                  setIsMobileMenuOpen(false);
                }}
                className={`flex flex-col items-center justify-center w-full h-12 transition-all ${
                  (activeTab === 'dashboard' || activeTab === 'tesouraria-facil') && !isMobileMenuOpen 
                    ? 'text-indigo-400 scale-105 font-bold' 
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Home className="h-5 w-5" />
                <span className="notranslate text-[9px] mt-1 text-center truncate max-w-[62px]" translate="no">
                  {isLocalProfile ? 'Tesouraria' : 'Início'}
                </span>
              </button>

              {/* Tab 2: Caixa / Meu Dinheiro */}
              <button 
                onClick={() => {
                  if (isLocalProfile) {
                    setActiveTab('tesouraria-facil');
                  } else {
                    const isCongregationUser = currentFilial.id !== 'SEDE' || portalMode === 'filial';
                    setActiveTab(isCongregationUser ? 'tesouraria-facil' : 'caixas');
                  }
                  setIsMobileMenuOpen(false);
                }}
                className={`flex flex-col items-center justify-center w-full h-12 transition-all ${
                  (activeTab === 'caixas' || (activeTab === 'tesouraria-facil' && (currentUser?.role === 'TESOUREIRO' || currentUser?.role === 'DIRIGENTE_LOCAL'))) && !isMobileMenuOpen 
                    ? 'text-indigo-400 scale-105 font-bold' 
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Coins className="h-5 w-5" />
                <span className="text-[9px] mt-1 text-center truncate max-w-[62px]">
                  {isLocalProfile ? 'Dinheiro' : 'Caixas'}
                </span>
              </button>

              {/* Tab 3 Central: Quick Actions Hub (+) / Registrar */}
              <div className="relative -top-3 flex items-center justify-center">
                <button 
                  onClick={() => setIsMobileLaunchOpen(true)}
                  className="flex items-center justify-center h-14 w-14 rounded-full bg-gradient-to-tr from-indigo-600 to-violet-500 text-white shadow-lg shadow-indigo-500/30 active:scale-95 transition-all focus:outline-none ring-4 ring-slate-900"
                  aria-label={isLocalProfile ? 'Registrar lançamento' : 'Atalhos rápidos'}
                >
                  <Plus className="h-7 w-7" />
                </button>
              </div>

              {/* Tab 4: Relatórios (Sede) ou Fechar Mês / Prestação (Filiais) */}
              {currentUser && (currentUser.role === 'ADMIN' || currentUser.role === 'PASTOR') ? (
                <button 
                  onClick={() => {
                    setActiveTab('relatorios');
                    setIsMobileMenuOpen(false);
                  }}
                  className={`flex flex-col items-center justify-center w-full h-12 transition-all ${
                    activeTab === 'relatorios' && !isMobileMenuOpen 
                      ? 'text-indigo-400 scale-105 font-bold' 
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <FileSpreadsheet className="h-5 w-5" />
                  <span className="text-[9px] mt-1 text-center truncate max-w-[62px]">Relatórios</span>
                </button>
              ) : (
                <button 
                  onClick={() => {
                    if (isLocalProfile) {
                      setActiveTab('tesouraria-facil');
                      setLocalModalTrigger('PRESTACAO');
                    } else {
                      setActiveTab('prestacoes');
                    }
                    setIsMobileMenuOpen(false);
                  }}
                  className={`flex flex-col items-center justify-center w-full h-12 transition-all ${
                    (activeTab === 'prestacoes' || (activeTab === 'tesouraria-facil' && (currentUser?.role === 'TESOUREIRO' || currentUser?.role === 'DIRIGENTE_LOCAL'))) && !isMobileMenuOpen 
                      ? 'text-indigo-400 scale-105 font-bold' 
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <ClipboardCheck className="h-5 w-5" />
                  <span className="text-[9px] mt-1 text-center truncate max-w-[62px]">
                    {isLocalProfile ? 'Fechar Mês' : 'Prestação'}
                  </span>
                </button>
              )}

              {/* Tab 5: Menu / Mais */}
              <button 
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                className={`flex flex-col items-center justify-center w-full h-12 transition-all ${
                  isMobileMenuOpen 
                    ? 'text-indigo-400 scale-105 font-bold' 
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {isMobileMenuOpen ? <XIcon className="h-5 w-5 text-indigo-400" /> : <MenuIcon className="h-5 w-5" />}
                <span className="text-[9px] mt-1 text-center truncate max-w-[62px]">
                  {isLocalProfile ? 'Mais' : 'Menu'}
                </span>
              </button>
            </>
          );
        })()}
      </div>

      {/* Central Quick Actions Hub Drawer */}
      <AnimatePresence>
        {isMobileLaunchOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.5 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMobileLaunchOpen(false)}
              className="print:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-xs"
            />
            {/* Slide-up bottom sheet */}
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 280 }}
              className="print:hidden fixed bottom-0 left-0 right-0 z-50 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 rounded-t-[2.5rem] p-6 shadow-2xl pb-12"
            >
              {/* Decorative handle bar */}
              <div className="mx-auto w-12 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full mb-6" />

              <div className="flex justify-between items-center mb-5">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">Transações & Lançamentos</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Atalhos rápidos para registro financeiro</p>
                </div>
                <button 
                  onClick={() => setIsMobileLaunchOpen(false)}
                  className="p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200"
                >
                  <XIcon className="h-4 w-4" />
                </button>
              </div>

              {/* Action Buttons Grid */}
              {(() => {
                const isLocalProfile = (currentUser?.role === 'TESOUREIRO' || currentUser?.role === 'DIRIGENTE_LOCAL') && currentUser?.filialId !== 'SEDE';
                return (
                  <div className="grid grid-cols-2 gap-4">
                    <button
                      onClick={() => {
                        if (isLocalProfile) {
                          setActiveTab('tesouraria-facil');
                          setLocalModalTrigger('RECEBER');
                        } else {
                          setActiveTab('receitas');
                        }
                        setIsMobileLaunchOpen(false);
                        setIsMobileMenuOpen(false);
                      }}
                      className="flex flex-col items-center justify-center p-4 rounded-2xl border border-emerald-100 dark:border-emerald-950/40 bg-emerald-50/40 dark:bg-emerald-950/15 text-emerald-700 dark:text-emerald-400 active:scale-95 transition-all text-center"
                    >
                      <div className="p-3 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 mb-2">
                        <PiggyBank className="h-6 w-6" />
                      </div>
                      <span className="text-xs font-bold">
                        {isLocalProfile ? 'Recebi Dinheiro' : 'Lançar Receita'}
                      </span>
                      <span className="text-[9px] text-slate-400 dark:text-slate-500 mt-0.5">Dízimos e ofertas</span>
                    </button>

                    <button
                      onClick={() => {
                        if (isLocalProfile) {
                          setActiveTab('tesouraria-facil');
                          setLocalModalTrigger('PAGAR');
                        } else {
                          setActiveTab('despesas');
                        }
                        setIsMobileLaunchOpen(false);
                        setIsMobileMenuOpen(false);
                      }}
                      className="flex flex-col items-center justify-center p-4 rounded-2xl border border-red-100 dark:border-red-950/40 bg-red-50/40 dark:bg-red-950/15 text-red-700 dark:text-red-400 active:scale-95 transition-all text-center"
                    >
                      <div className="p-3 rounded-full bg-red-100 dark:bg-red-950/70 text-red-600 mb-2">
                        <Receipt className="h-6 w-6" />
                      </div>
                      <span className="text-xs font-bold">
                        {isLocalProfile ? 'Paguei Alguma Coisa' : 'Lançar Despesa'}
                      </span>
                      <span className="text-[9px] text-slate-400 dark:text-slate-500 mt-0.5">Gastos e contas</span>
                    </button>

                    <button
                      onClick={() => {
                        if (isLocalProfile) {
                          setActiveTab('tesouraria-facil');
                          setLocalModalTrigger('RECEBER');
                        } else {
                          setActiveTab('dizimistas');
                        }
                        setIsMobileLaunchOpen(false);
                        setIsMobileMenuOpen(false);
                      }}
                      className="flex flex-col items-center justify-center p-4 rounded-2xl border border-indigo-100 dark:border-indigo-950/40 bg-indigo-50/40 dark:bg-indigo-950/15 text-indigo-700 dark:text-indigo-400 active:scale-95 transition-all text-center"
                    >
                      <div className="p-3 rounded-full bg-indigo-100 dark:bg-indigo-950/70 text-indigo-600 mb-2">
                        <Users className="h-6 w-6" />
                      </div>
                      <span className="text-xs font-bold">
                        {isLocalProfile ? 'Dízimo por Membro' : 'Dizimistas'}
                      </span>
                      <span className="text-[9px] text-slate-400 dark:text-slate-500 mt-0.5">Fidelidade e membros</span>
                    </button>

                    <button
                      onClick={() => {
                        if (isLocalProfile) {
                          setActiveTab('tesouraria-facil');
                          setLocalModalTrigger('PATRIMONIO');
                        } else {
                          setActiveTab('patrimonio');
                        }
                        setIsMobileLaunchOpen(false);
                        setIsMobileMenuOpen(false);
                      }}
                      className="flex flex-col items-center justify-center p-4 rounded-2xl border border-amber-150 dark:border-amber-950/40 bg-amber-50/40 dark:bg-amber-950/15 text-amber-700 dark:text-amber-400 active:scale-95 transition-all text-center"
                    >
                      <div className="p-3 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-600 mb-2">
                        <Package className="h-6 w-6" />
                      </div>
                      <span className="text-xs font-bold">
                        {isLocalProfile ? 'Meus Bens' : 'Bens Patrimoniais'}
                      </span>
                      <span className="text-[9px] text-slate-400 dark:text-slate-500 mt-0.5">Cuidar da igreja</span>
                    </button>
                  </div>
                );
              })()}

              {/* Quick Actions Footer */}
              <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                  Ambiente Seguro
                </span>
                <button 
                  onClick={() => {
                    const isLocalProfile = (currentUser?.role === 'TESOUREIRO' || currentUser?.role === 'DIRIGENTE_LOCAL') && currentUser?.filialId !== 'SEDE';
                    if (isLocalProfile) {
                      setActiveTab('tesouraria-facil');
                    } else {
                      setActiveTab('caixas');
                    }
                    setIsMobileLaunchOpen(false);
                  }}
                  className="text-indigo-600 dark:text-indigo-400 font-bold active:underline"
                >
                  {((currentUser?.role === 'TESOUREIRO' || currentUser?.role === 'DIRIGENTE_LOCAL') && currentUser?.filialId !== 'SEDE') 
                    ? 'Ir para Tesouraria Fácil →' 
                    : 'Abrir/Fechar Caixa →'}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Master Navigation Mobile Menu Drawer */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            initial={{ y: '100%', opacity: 0.8 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0.8 }}
            transition={{ type: 'spring', damping: 30, stiffness: 220 }}
            className="print:hidden fixed inset-0 z-40 bg-slate-900 text-white flex flex-col pt-24 pb-20 px-5 overflow-hidden"
          >
            {/* Header profile badge inside mobile menu */}
            <div className="flex items-center justify-between pb-5 border-b border-slate-800">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-600 text-white font-bold text-base shadow-lg shadow-indigo-600/20">
                  {currentUser.name.charAt(0)}
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-white truncate max-w-[160px]">
                    {currentUser.name}
                  </h3>
                  <p className="text-[10px] text-indigo-300 font-bold tracking-wider uppercase">
                    {currentUser.role === 'ADMIN' ? 'Administrador' : currentUser.role === 'PASTOR' ? 'Pastor Presidente' : 'Tesoureiro'}
                  </p>
                  <button
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      setIsChangePasswordOpen(true);
                    }}
                    className="text-[10px] text-indigo-400 hover:text-indigo-300 font-bold hover:underline block mt-1 cursor-pointer text-left"
                    id="mobile-change-password-btn"
                  >
                    Alterar minha senha
                  </button>
                </div>
              </div>

              {/* Close button */}
              <button 
                onClick={() => setIsMobileMenuOpen(false)}
                className="p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white"
              >
                <XIcon className="h-5 w-5" />
              </button>
            </div>

            {/* Mobile Local Mode & Sync Status Card */}
            {(() => {
              const status = syncService.getStatus();
              const canToggleTest = currentUser.role === 'ADMIN' || currentUser.role === 'PASTOR' || Boolean((import.meta as any).env?.DEV);
              return (
                <div className={`mt-3.5 p-3 rounded-2xl border text-xs flex flex-col gap-2 transition-all shrink-0 ${
                  status.state === 'ONLINE'
                    ? 'bg-emerald-950/30 border-emerald-900/40 text-emerald-300'
                    : status.state === 'CONTINGENCY_TEST'
                      ? 'bg-amber-950/40 border-amber-800/60 text-amber-200'
                      : 'bg-red-950/40 border-red-800/60 text-red-200'
                }`}>
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`p-2 rounded-xl shrink-0 ${
                        status.state === 'ONLINE'
                          ? 'bg-emerald-900/60 text-emerald-300'
                          : status.state === 'CONTINGENCY_TEST'
                            ? 'bg-amber-900/60 text-amber-300'
                            : 'bg-red-900/60 text-red-300'
                      }`}>
                        {status.state === 'ONLINE' ? <Wifi className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}
                      </div>
                      <div className="min-w-0">
                        <p className="font-extrabold text-[11px] uppercase tracking-wider leading-tight truncate">
                          {status.state === 'ONLINE' && '🟢 Conectado à Sede'}
                          {status.state === 'CONTINGENCY_TEST' && '🟠 Funcionando Localmente (Modo Teste)'}
                          {status.state === 'OFFLINE_REAL' && '🔴 Sem Conexão com a Internet'}
                        </p>
                        <p className="text-[10px] text-slate-400 truncate mt-0.5">
                          {status.pendingQueueCount > 0 
                            ? `🟠 ${status.pendingQueueCount} lançamento(s) aguardando sincronização`
                            : status.isSyncing 
                              ? '🔄 Sincronizando com a Sede...' 
                              : '✅ 100% Sincronizado com a Sede'}
                        </p>
                      </div>
                    </div>

                    {status.state === 'ONLINE' && (
                      <button
                        onClick={() => syncService.triggerSync(currentUser, currentFilial.id)}
                        disabled={status.isSyncing}
                        className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-[10px] uppercase tracking-wider shrink-0 transition cursor-pointer flex items-center gap-1 shadow-xs"
                      >
                        <RefreshCw className={`h-3 w-3 ${status.isSyncing ? 'animate-spin' : ''}`} />
                        <span>{status.isSyncing ? 'Enviando...' : 'Sincronizar'}</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-1 border-t border-slate-800/60 text-[9px] text-slate-400">
                    <span>Última sync bem-sucedida: <strong className="text-slate-200">{status.formattedLastSuccessfulSync}</strong></span>
                    {canToggleTest && (
                      <button
                        onClick={() => {
                          const target = !isSimulatedOffline;
                          syncService.setSimulatedOffline(target, currentUser, currentFilial.id);
                          setIsSimulatedOffline(target);
                        }}
                        className="text-amber-400 hover:underline font-bold"
                      >
                        {isSimulatedOffline ? 'Reconectar à Sede' : 'Testar Modo Local'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Premium Mobile Menu Search Bar */}
            <div className="mt-4 relative shrink-0">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400 pointer-events-none">
                <SearchIcon className="h-4 w-4" />
              </span>
              <input 
                type="text" 
                placeholder="Buscar módulo ou serviço..."
                value={mobileMenuSearch}
                onChange={(e) => setMobileMenuSearch(e.target.value)}
                className="w-full bg-slate-800/60 border border-slate-850 rounded-2xl pl-10 pr-4 py-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
              />
              {mobileMenuSearch && (
                <button 
                  onClick={() => setMobileMenuSearch('')}
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-white text-[10px] font-bold"
                >
                  Limpar
                </button>
              )}
            </div>

            {/* Grid of Categorized Modules */}
            <div className="flex-1 overflow-y-auto mt-4 pr-1 pb-12 space-y-6">
              {['Essencial', 'Lançamentos', 'Financeiro', 'Patrimônio', 'Avançado'].map(cat => {
                const modulesList = [
                  { id: 'tesouraria-facil', label: 'Tesouraria Fácil', icon: Sparkles, category: 'Essencial', desc: 'Interface intuitiva para congregações' },
                  { id: 'dashboard', label: 'Início', icon: LayoutDashboard, category: 'Essencial', desc: 'Painel Geral' },
                  { id: 'caixas', label: 'Controle de Caixas', icon: Coins, category: 'Essencial', desc: 'Abertura e Fechamento' },
                  { id: 'receitas', label: 'Lançar Receitas', icon: PiggyBank, category: 'Lançamentos', desc: 'Entrada de dízimos/ofertas' },
                  { id: 'dizimistas', label: 'Controle Dizimistas', icon: Users, category: 'Lançamentos', desc: 'Cadastro e históricos' },
                  { id: 'despesas', label: 'Lançar Despesas', icon: Receipt, category: 'Lançamentos', desc: 'Pagamentos e compras' },
                  { id: 'contas-pagar', label: 'Contas a Pagar', icon: CalendarClock, category: 'Financeiro', desc: 'Alertas e recorrentes' },
                  { id: 'patrimonio', label: 'Bens Patrimoniais', icon: Package, category: 'Patrimônio', desc: 'Cadastro e tombamento' },
                  { id: 'conciliacao', label: 'Conciliação Bancária', icon: RefreshCw, category: 'Financeiro', desc: 'OFX e PDF bancário' },
                  { id: 'fluxo-projetado', label: 'Fluxo Projetado', icon: TrendingUp, category: 'Financeiro', desc: 'Projeção 30/60/90 dias' },
                  { id: 'orcamento', label: 'Orçamento Anual', icon: Target, category: 'Financeiro', desc: 'Acompanhar tetos' },
                  { id: 'projecao-ia', label: 'Projeção Preditiva IA', icon: BrainCircuit, category: 'Financeiro', desc: 'Previsão Gemini 3.6' },
                  { id: 'prestacoes', label: currentUser.role === 'ADMIN' || currentUser.role === 'PASTOR' ? 'Aprovar Contas' : 'Prestar Contas', icon: ClipboardCheck, category: 'Patrimônio', desc: 'Envio mensal consolidado' },
                  { id: 'relatorios', label: 'Relatórios & Balancete', icon: FileSpreadsheet, category: 'Essencial', desc: 'Exportar Excel e PDFs' },
                  { id: 'auditoria', label: 'Auditoria de Ações', icon: History, category: 'Avançado', desc: 'Logs e IPs de usuários', adminOnly: true },
                  { id: 'supabase', label: 'Banco de Dados SQL', icon: Database, category: 'Avançado', desc: 'Estrutura Supabase RLS', adminOnly: true },
                  { id: 'pwa', label: 'Offline & Instalação', icon: Smartphone, category: 'Avançado', desc: 'Configurações de PWA' }
                ];

                const isLocalProfile = (currentUser.role === 'TESOUREIRO' || currentUser.role === 'DIRIGENTE_LOCAL') && currentUser.filialId !== 'SEDE';
                const isPresidenteProfile = currentUser.role === 'PASTOR';

                const filtered = modulesList.filter(item => {
                  if (isLocalProfile) {
                    return item.id === 'tesouraria-facil' && item.category === cat &&
                      (mobileMenuSearch === '' || 
                        item.label.toLowerCase().includes(mobileMenuSearch.toLowerCase()) ||
                        item.desc.toLowerCase().includes(mobileMenuSearch.toLowerCase())
                      );
                  }

                  if (isPresidenteProfile) {
                    const PRESIDENTE_ALLOWED_MODULES = ['tesouraria-facil', 'dashboard', 'prestacoes', 'relatorios'];
                    return PRESIDENTE_ALLOWED_MODULES.includes(item.id) && item.category === cat &&
                      (mobileMenuSearch === '' || 
                        item.label.toLowerCase().includes(mobileMenuSearch.toLowerCase()) ||
                        item.desc.toLowerCase().includes(mobileMenuSearch.toLowerCase())
                      );
                  }

                  const allowedRolesMap: Record<string, string[]> = {
                    'tesouraria-facil': ['ADMIN', 'PASTOR', 'TESOUREIRO', 'DIRIGENTE_LOCAL'],
                    dashboard: ['ADMIN', 'PASTOR', 'TESOUREIRO', 'DIRIGENTE_LOCAL'],
                    caixas: ['ADMIN', 'TESOUREIRO', 'DIRIGENTE_LOCAL'],
                    receitas: ['ADMIN', 'TESOUREIRO', 'DIRIGENTE_LOCAL'],
                    dizimistas: ['ADMIN', 'TESOUREIRO', 'DIRIGENTE_LOCAL'],
                    despesas: ['ADMIN', 'TESOUREIRO', 'DIRIGENTE_LOCAL'],
                    'contas-pagar': ['ADMIN', 'TESOUREIRO', 'DIRIGENTE_LOCAL'],
                    patrimonio: ['ADMIN', 'TESOUREIRO', 'DIRIGENTE_LOCAL'],
                    prestacoes: ['ADMIN', 'PASTOR', 'TESOUREIRO', 'DIRIGENTE_LOCAL'],
                    relatorios: ['ADMIN', 'PASTOR'],
                    conciliacao: ['ADMIN', 'TESOUREIRO'],
                    'fluxo-projetado': ['ADMIN', 'TESOUREIRO', 'SEGUNDO_TESOUREIRO', 'DIRIGENTE_LOCAL'],
                    orcamento: ['ADMIN', 'TESOUREIRO', 'SEGUNDO_TESOUREIRO', 'DIRIGENTE_LOCAL'],
                    'projecao-ia': ['ADMIN', 'TESOUREIRO', 'SEGUNDO_TESOUREIRO', 'DIRIGENTE_LOCAL'],
                    auditoria: ['ADMIN'],
                    usuarios: ['ADMIN'],
                    configuracoes: ['ADMIN'],
                    supabase: ['ADMIN'],
                    pwa: ['ADMIN'],
                  };
                  const allowed = allowedRolesMap[item.id] || ['ADMIN'];
                  if (!allowed.includes(currentUser.role)) return false;

                  return item.category === cat && 
                    (mobileMenuSearch === '' || 
                      item.label.toLowerCase().includes(mobileMenuSearch.toLowerCase()) ||
                      item.desc.toLowerCase().includes(mobileMenuSearch.toLowerCase())
                    );
                });

                if (filtered.length === 0) return null;

                return (
                  <div key={cat} className="space-y-2">
                    <h4 className="text-[10px] font-extrabold text-indigo-400 uppercase tracking-widest pl-1">
                      {cat}
                    </h4>
                    <div className="grid grid-cols-2 gap-3">
                      {filtered.map(item => {
                        const Icon = item.icon;
                        const isActive = activeTab === item.id;
                        return (
                          <button
                            key={item.id}
                            onClick={() => {
                              setActiveTab(item.id as TabId);
                              setIsMobileMenuOpen(false);
                            }}
                            className={`flex flex-col items-start p-3.5 rounded-2xl border transition-all text-left group ${
                              isActive 
                                ? 'bg-indigo-600/90 border-indigo-500 text-white shadow-lg' 
                                : 'bg-slate-800/40 border-slate-800/60 hover:bg-slate-850 hover:border-slate-700 text-slate-200'
                            }`}
                          >
                            <div className={`p-2 rounded-xl mb-3 transition-colors ${
                              isActive ? 'bg-indigo-700/80 text-white' : 'bg-slate-800 text-indigo-400 group-hover:bg-slate-700'
                            }`}>
                              <Icon className="h-4 w-4" />
                            </div>
                            <span className="notranslate text-xs font-bold truncate w-full" translate="no">{item.label}</span>
                            <span className={`text-[9px] mt-0.5 truncate w-full ${isActive ? 'text-indigo-200/80' : 'text-slate-500'}`}>
                              {item.desc}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {mobileMenuSearch && (
                <div className="text-center py-10 text-slate-500">
                  <p className="text-xs">Nenhum módulo encontrado</p>
                </div>
              )}
            </div>

            {/* Mobile Footer logout & lock */}
            <div className="pt-4 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500 shrink-0">
              <span>AD Brás PB v1.0.0</span>
              <button 
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  if (handleLogout) handleLogout();
                }}
                className="text-red-400 font-extrabold hover:text-red-300"
              >
                Sair do Sistema &rarr;
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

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
