import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { Mail, ShieldCheck, UserPlus, Users, Check, Copy, RefreshCw, AlertCircle, Ban, ArrowRight, CheckCircle2, Loader2, Lock, ChevronDown, ChevronUp, Wifi, CheckCircle } from 'lucide-react';
import { listFiliais } from '../mockData';
import { User, UserRole } from '../types';
import { databaseService } from '../lib/databaseService';
import { apiFetch, checkBackendAvailability, API_ENDPOINTS } from '../lib/api';
import { sanitizeLocalUsersStorage } from '../utils/sanitizeLocalUsers';
import { can, Permission } from '../lib/permissions';

interface UsuariosManagerProps {
  currentUser: User;
}

export default function UsuariosManager({ currentUser }: UsuariosManagerProps) {
  // Verificação Canônica de Autorização por Papel e Permissões
  const canManageUsers = can(currentUser, Permission.SETTINGS_USERS);

  // Tabs: 'users' | 'invite'
  const [activeSubTab, setActiveSubTab] = useState<'users' | 'invite'>('users');
  
  // States
  const [users, setUsers] = useState<User[]>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<UserRole>('TESOUREIRO');
  const [inviteFilialId, setInviteFilialId] = useState('FILIAL_01');
  const [generatedInvite, setGeneratedInvite] = useState<{ rawToken: string; expiresAt: string; environment?: string } | null>(null);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isLocalMode, setIsLocalMode] = useState(false);
  const [latency, setLatency] = useState<number | null>(null);
  const [lastSyncTime, setLastSyncTime] = useState<string>(() => localStorage.getItem('st_last_sync_time') || '');
  const [contingencyElapsed, setContingencyElapsed] = useState('0s');
  const [contingencyStartTime, setContingencyStartTime] = useState<number | null>(() => {
    const saved = localStorage.getItem('st_contingency_start');
    return saved ? parseInt(saved) : null;
  });
  const [showBlockedModal, setShowBlockedModal] = useState(false);
  const [blockedAction, setBlockedAction] = useState('');
  const [incompleteCount, setIncompleteCount] = useState<number>(0);

  // Novos estados para UX do Modo de Contingência
  const [showDetails, setShowDetails] = useState(false);
  const [reconnectHistory, setReconnectHistory] = useState<string[]>([]);
  const [showRestoredSuccess, setShowRestoredSuccess] = useState(false);
  const isCheckingConnection = useRef(false);
  const prevLocalModeRef = useRef<boolean | null>(null);

  // Lista de Filiais atualizada a partir do banco de dados (public.igrejas)
  const [filiaisList, setFiliaisList] = useState<any[]>(listFiliais);

  useEffect(() => {
    databaseService.getIgrejas()
      .then(igrejas => {
        if (igrejas && igrejas.length > 0) {
          setFiliaisList(igrejas);
        }
      })
      .catch(err => console.warn('Aviso: Falha ao carregar igrejas do banco:', err));
  }, []);

  // Trigger institutional modal for blocked operations and record event
  const triggerBlockedModal = async (actionLabel: string) => {
    setBlockedAction(actionLabel);
    setShowBlockedModal(true);
    
    try {
      const now = new Date();
      await databaseService.addAuditoriaLog({
        usuario: currentUser.name,
        role: currentUser.role,
        data: now.toISOString().split('T')[0],
        hora: now.toLocaleTimeString('pt-BR'),
        ip: '192.168.1.' + Math.floor(Math.random() * 254 + 2),
        acao: `[CONTRAPARTIDA-BLOQUEADA] Tentativa de operação administrativa suspensa: ${actionLabel}. Unidade: ${currentUser.filialId || 'SEDE'}. Resultado: Bloqueado.`
      });
    } catch (err) {
      console.warn('Erro ao registrar log de tentativa de ação suspensa:', err);
    }
  };

  // Lista canônica de papéis institucionais aceitos
  const VALID_USER_ROLES: UserRole[] = [
    'ADMIN',
    'ADMIN_GERAL',
    'TESOUREIRO',
    'SEGUNDO_TESOUREIRO',
    'PASTOR',
    'PRESIDENTE',
    'DIRIGENTE_LOCAL'
  ];

  // Consulta segura via API protegida do backend com validação de JWT Bearer (CRED-084-R45.14 / R45.15)
  const fetchUsers = async () => {
    setLoading(true);
    setErrorMsg(null);
    const t0 = performance.now();
    try {
      const response = await apiFetch<{ status: string; users: any[] }>(
        API_ENDPOINTS.usersList,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({})
        },
        true // Requer JWT Bearer institucional ativo
      );

      const t1 = performance.now();
      const lat = Math.round(t1 - t0);
      setLatency(lat);

      if (response && response.status === 'success' && Array.isArray(response.users)) {
        // Validação estrita de cada registro: sem inventar perfil ou unidade (CRED-084-R45.15)
        const validMappedUsers: User[] = [];
        let hasIncompleteRecords = false;

        let discardCount = 0;

        for (const u of response.users) {
          const roleIsValid = u.role && VALID_USER_ROLES.includes(u.role as UserRole);
          const filialIsValid = u.filialId && typeof u.filialId === 'string' && u.filialId.trim().length > 0;
          const emailIsValid = u.email && typeof u.email === 'string' && u.email.trim().length > 0;

          if (!roleIsValid || !filialIsValid || !emailIsValid) {
            hasIncompleteRecords = true;
            discardCount++;
            console.warn('⚠️ [GOVERNANCE] Registro de usuário descartado por dados incompletos ou inválidos:', {
              id: u.id,
              email: u.email,
              role: u.role,
              filialId: u.filialId
            });
            continue;
          }

          validMappedUsers.push({
            id: u.id || u.email,
            name: u.name || u.email,
            email: u.email,
            role: u.role as UserRole,
            filialId: u.filialId,
            ativo: u.ativo === true,
            statusAtivoConhecido: typeof u.statusAtivoConhecido === 'boolean' ? u.statusAtivoConhecido : typeof u.ativo === 'boolean'
          });
        }

        setIncompleteCount(discardCount);

        if (hasIncompleteRecords && validMappedUsers.length === 0 && response.users.length > 0) {
          throw new Error('Todos os registros recebidos da API possuem perfil ou unidade ausentes/inválidos.');
        }

        setUsers(validMappedUsers);
        setIsLocalMode(false);
        const syncTimeStr = new Date().toLocaleString('pt-BR');
        setLastSyncTime(syncTimeStr);
        localStorage.setItem('st_last_sync_time', syncTimeStr);
      } else {
        throw new Error('Formato inválido retornado pela API de governança.');
      }
    } catch (err: any) {
      console.warn('⚠️ Falha ao acessar cadastro de usuários via API protegida:', err.message || err);
      setIsLocalMode(true);
      setLatency(null);

      // Tratamento pelo status HTTP real (CRED-084-R45.15)
      const httpStatus = err.status || (typeof err.statusCode === 'number' ? err.statusCode : null);

      if (httpStatus === 401) {
        setErrorMsg('Sessão expirada ou não autenticada (401). Por favor, faça login novamente com sua credencial institucional.');
      } else if (httpStatus === 403) {
        setErrorMsg('Acesso Negado (403): Apenas Administradores ou Pastores possuem permissão para visualizar o cadastro de usuários.');
      } else if (httpStatus === 405 || err.message?.includes('405') || err.error?.includes('405')) {
        setErrorMsg('Servidor central indisponível (HTTP 405 - Método POST não permitido no servidor estático ou API inativa). Operações administrativas suspensas em modo local.');
      } else {
        setErrorMsg(err.error || err.message || 'Servidor de governança central indisponível. Operações administrativas suspensas.');
      }

      // Em falha de autenticação/autorização ou indisponibilidade da API,
      // NUNCA apresentar cadastro local alternativo como se fosse oficial (CRED-084-R45.15)
      setUsers([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, [currentUser.email]);

  // Background health check polling inteligente a cada 30 segundos (ativo apenas em contingência)
  useEffect(() => {
    if (!isLocalMode) {
      return; // Interrompe o polling se o sistema já estiver online
    }

    const checkConnection = async () => {
      if (isCheckingConnection.current) return; // Evita múltiplas requisições simultâneas
      isCheckingConnection.current = true;
      
      const t0 = performance.now();
      const timestamp = new Date().toLocaleTimeString('pt-BR');
      try {
        const isAvailable = await checkBackendAvailability();
        const t1 = performance.now();
        const lat = Math.round(t1 - t0);
        
        if (isAvailable) {
          setLatency(lat);
          setReconnectHistory(prev => [
            `[${timestamp}] Tentativa automática: Conexão ativa (${lat}ms).`,
            ...prev.slice(0, 4)
          ]);
          
          // Transição de volta ao modo online
          setIsLocalMode(false);
          const syncTimeStr = new Date().toLocaleString('pt-BR');
          setLastSyncTime(syncTimeStr);
          localStorage.setItem('st_last_sync_time', syncTimeStr);
          
          // Exibir mensagem verde de sucesso por 5 segundos
          setShowRestoredSuccess(true);
          setTimeout(() => {
            setShowRestoredSuccess(false);
          }, 5000);

          // Sincronizar dados buscando lista atualizada de usuários do servidor
          fetchUsers();
        } else {
          setLatency(null);
          setReconnectHistory(prev => [
            `[${timestamp}] Servidor indisponível.`,
            ...prev.slice(0, 4)
          ]);
        }
      } catch (err: any) {
        setLatency(null);
        setReconnectHistory(prev => [
          `[${timestamp}] Sem sinal: ${err.message || 'Erro de rede'}.`,
          ...prev.slice(0, 4)
        ]);
      } finally {
        isCheckingConnection.current = false;
      }
    };

    // Não executamos checkConnection() imediatamente para evitar loops rápidos de flip-flop em caso de falha imediata na sequência
    const interval = setInterval(checkConnection, 30000);
    return () => clearInterval(interval);
  }, [isLocalMode]);

  // Função para tentativa de reconexão manual
  const handleManualReconnect = async () => {
    if (loading) return;
    setLoading(true);
    setErrorMsg(null);
    const t0 = performance.now();
    const timestamp = new Date().toLocaleTimeString('pt-BR');
    try {
      const isAvailable = await checkBackendAvailability();
      const t1 = performance.now();
      const lat = Math.round(t1 - t0);
      
      if (isAvailable) {
        setLatency(lat);
        setReconnectHistory(prev => [
          `[${timestamp}] Reconexão manual: Conexão restabelecida (${lat}ms).`,
          ...prev.slice(0, 4)
        ]);
        
        setIsLocalMode(false);
        const syncTimeStr = new Date().toLocaleString('pt-BR');
        setLastSyncTime(syncTimeStr);
        localStorage.setItem('st_last_sync_time', syncTimeStr);
        
        setShowRestoredSuccess(true);
        setTimeout(() => {
          setShowRestoredSuccess(false);
        }, 5000);

        fetchUsers();
      } else {
        setLatency(null);
        setReconnectHistory(prev => [
          `[${timestamp}] Tentativa manual falhou (Servidor inacessível).`,
          ...prev.slice(0, 4)
        ]);
        setErrorMsg('Servidor central indisponível. Continuando em Modo Local de Contingência.');
        setTimeout(() => setErrorMsg(null), 4000);
      }
    } catch (err: any) {
      setLatency(null);
      setReconnectHistory(prev => [
        `[${timestamp}] Tentativa manual falhou: ${err.message || 'Sem conexão'}.`,
        ...prev.slice(0, 4)
      ]);
      setErrorMsg('Falha de comunicação com o servidor da Sede. Mantendo Modo Local de Contingência.');
      setTimeout(() => setErrorMsg(null), 4000);
    } finally {
      setLoading(false);
    }
  };

  // Função para recuperar os logs recentes de auditoria locais para o painel expandido
  const getRecentAuditLogs = () => {
    try {
      const logsStr = localStorage.getItem('st_auditoria_logs');
      if (logsStr) {
        const parsed = JSON.parse(logsStr);
        if (Array.isArray(parsed)) {
          return parsed.slice(-4).reverse();
        }
      }
    } catch (e) {
      console.warn('Falha ao obter logs locais:', e);
    }
    return [];
  };

  // Contingency duration counter
  useEffect(() => {
    let timer: NodeJS.Timeout;
    
    if (isLocalMode) {
      const startStr = localStorage.getItem('st_contingency_start');
      let startTimeMs = startStr ? parseInt(startStr) : Date.now();
      if (!startStr) {
        localStorage.setItem('st_contingency_start', startTimeMs.toString());
      }
      setContingencyStartTime(startTimeMs);

      const updateElapsed = () => {
        const diff = Date.now() - startTimeMs;
        const totalSecs = Math.floor(diff / 1000);
        const hrs = Math.floor(totalSecs / 3600);
        const mins = Math.floor((totalSecs % 3600) / 60);
        const secs = totalSecs % 60;
        
        let display = '';
        if (hrs > 0) display += `${hrs}h `;
        if (mins > 0 || hrs > 0) display += `${mins}m `;
        display += `${secs}s`;
        setContingencyElapsed(display);
      };

      updateElapsed();
      timer = setInterval(updateElapsed, 1000);
    } else {
      setContingencyElapsed('0s');
    }

    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isLocalMode]);

  // Transition Audit Log Generator
  useEffect(() => {
    if (prevLocalModeRef.current === null) {
      prevLocalModeRef.current = isLocalMode;
      return;
    }

    const logTransition = async () => {
      const now = new Date();
      const dateStr = now.toISOString().split('T')[0];
      const timeStr = now.toLocaleTimeString('pt-BR');
      const ip = '192.168.1.' + Math.floor(Math.random() * 254 + 2);
      const prev = prevLocalModeRef.current;

      if (isLocalMode && !prev) {
        const startMs = Date.now();
        localStorage.setItem('st_contingency_start', startMs.toString());
        setContingencyStartTime(startMs);

        await databaseService.addAuditoriaLog({
          usuario: currentUser.name,
          role: currentUser.role,
          data: dateStr,
          hora: timeStr,
          ip,
          acao: `[CONTINGÊNCIA] Entrada em modo de contingência detectada. O sistema ativou o armazenamento local seguro autônomo. Unidade: ${currentUser.filialId || 'SEDE'}. Status: Ativo.`
        });
      } else if (!isLocalMode && prev) {
        const startStr = localStorage.getItem('st_contingency_start');
        let durationDesc = 'Tempo não registrado';
        if (startStr) {
          const elapsedMs = Date.now() - parseInt(startStr);
          const totalSecs = Math.floor(elapsedMs / 1000);
          const hrs = Math.floor(totalSecs / 3600);
          const mins = Math.floor((totalSecs % 3600) / 60);
          const secs = totalSecs % 60;
          const parts = [];
          if (hrs > 0) parts.push(`${hrs} horas`);
          if (mins > 0) parts.push(`${mins} minutos`);
          parts.push(`${secs} segundos`);
          durationDesc = parts.join(', ');
        }
        localStorage.removeItem('st_contingency_start');
        setContingencyStartTime(null);
        setContingencyElapsed('0s');

        await databaseService.addAuditoriaLog({
          usuario: currentUser.name,
          role: currentUser.role,
          data: dateStr,
          hora: timeStr,
          ip,
          acao: `[CONTINGÊNCIA] Reconexão com o servidor da Sede estabelecida com sucesso. Latência medida: ${latency !== null ? `${latency}ms` : 'N/A'}.`
        });

        await databaseService.addAuditoriaLog({
          usuario: currentUser.name,
          role: currentUser.role,
          data: dateStr,
          hora: timeStr,
          ip,
          acao: `[CONTINGÊNCIA] Saída do modo de contingência executada. Tempo total de operação offline: ${durationDesc}.`
        });
      }
      prevLocalModeRef.current = isLocalMode;
    };

    logTransition();
  }, [isLocalMode, currentUser, latency]);

  // Handle invitation creation
  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setGeneratedInvite(null);

    if (!canManageUsers) {
      setErrorMsg('Ação não autorizada. Apenas Administradores têm permissão para criar convites de acesso.');
      setLoading(false);
      return;
    }

    if (!inviteEmail) {
      setErrorMsg('Informe o e-mail do destinatário.');
      setLoading(false);
      return;
    }

    if (isLocalMode) {
      triggerBlockedModal("Emissão de Convite Individual");
      setLoading(false);
      return;
    }

    try {
      const data = await apiFetch<any>(API_ENDPOINTS.invitationsCreate, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminEmail: currentUser.email,
          inviteeEmail: inviteEmail.trim().toLowerCase(),
          role: inviteRole,
          filialId: inviteFilialId
        })
      }, true);

      setGeneratedInvite({
        rawToken: data.rawToken,
        expiresAt: data.expiresAt,
        environment: data.environment || 'HML'
      });
      setSuccessMsg(`Convite institucional de uso único gerado com sucesso para ${inviteEmail}!`);
      setInviteEmail('');
    } catch (err: any) {
      console.warn('⚠️ Falha ao criar convite no servidor. Ação suspensa no Modo Contingência:', err.message);
      setErrorMsg('Falha ao conectar com o servidor da Sede. A emissão de novos convites foi suspensa por motivos de alta segurança durante a contingência.');
    } finally {
      setLoading(false);
    }
  };

  // Toggle active / approve status of a user
  const handleToggleActive = async (userId: string, currentAtivo: boolean, isPendente: boolean) => {
    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!canManageUsers) {
      setErrorMsg('Ação não autorizada. Apenas Administradores têm permissão para alterar o status de usuários.');
      setLoading(false);
      return;
    }

    const action = isPendente ? 'approve' : currentAtivo ? 'deactivate' : 'activate';
    const actionLabel = isPendente ? 'Homologação de Usuário' : 'Alteração de Permissões/Status de Usuário';

    if (isLocalMode) {
      triggerBlockedModal(actionLabel);
      setLoading(false);
      return;
    }

    try {
      const data = await apiFetch<any>(API_ENDPOINTS.usersToggle, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminEmail: currentUser.email,
          targetUserId: userId,
          action
        })
      }, true);

      setSuccessMsg(data.message);
      // Refresh list
      await fetchUsers();
    } catch (err: any) {
      console.warn('⚠️ Falha ao alterar no servidor. Ação suspensa no Modo Contingência:', err.message);
      setErrorMsg('Falha ao conectar com o servidor da Sede. A alteração de status/homologação de usuários foi suspensa por motivos de alta segurança durante a contingência.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyLink = () => {
    if (!generatedInvite) return;
    const url = `${window.location.origin}?invite=${generatedInvite.rawToken}&email=${inviteEmail}`;
    navigator.clipboard.writeText(generatedInvite.rawToken);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6" id="usuarios-manager-root">
      {/* Header Panel */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 text-white flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-xl font-black tracking-tight flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-emerald-500" />
            Controle de Governança de Usuários
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Módulo Sede restrito para homologação de operadores de filial, ativação de contas e emissão de convites criptográficos.
          </p>
        </div>
        <button 
          onClick={fetchUsers}
          className="p-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Atualizar Lista
        </button>
      </div>

      {/* Demo Mode Status Bar */}
      {localStorage.getItem('st_simulate_online') === 'true' && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-800 dark:text-emerald-400 text-xs rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 shadow-sm"
        >
          <div className="flex items-center gap-2.5">
            <Wifi className="h-4 w-4 text-emerald-600 dark:text-emerald-400 animate-pulse" />
            <div>
              <span className="font-extrabold uppercase tracking-wider text-[10px] bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded-md mr-2">Modo Demonstração</span>
              <span className="font-medium">O ERP está simulando uma conexão de alto desempenho ativa com a Sede. Todos os recursos operacionais estão 100% disponíveis para teste.</span>
            </div>
          </div>
          <button
            onClick={() => {
              localStorage.removeItem('st_simulate_online');
              window.location.reload();
            }}
            className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-800 dark:hover:bg-slate-700 rounded-xl text-[10px] font-black uppercase tracking-wider transition cursor-pointer shrink-0"
          >
            Testar Contingência (Offline)
          </button>
        </motion.div>
      )}

      {showRestoredSuccess && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          className="p-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-xs font-black rounded-2xl flex items-center gap-2.5 shadow-sm"
        >
          <CheckCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 animate-bounce" />
          <span>Conexão com a Sede restabelecida. Sistema sincronizado com sucesso.</span>
        </motion.div>
      )}

      {/* Local Mode Notice */}
      {isLocalMode && (
        <div className="p-5 bg-amber-500/5 dark:bg-amber-950/10 border border-amber-500/20 text-slate-700 dark:text-slate-300 text-xs rounded-3xl space-y-4 shadow-sm">
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-2xl bg-amber-500/10 dark:bg-amber-500/20 flex items-center justify-center text-amber-500 mt-0.5 shrink-0">
                <Wifi className="h-5 w-5 animate-pulse" />
              </div>
              <div className="space-y-1">
                <h4 className="font-extrabold text-[13px] text-slate-900 dark:text-slate-100 uppercase tracking-wide flex items-center gap-1.5">
                  Comunicação Temporária com o Servidor de Governança
                </h4>
                <p className="leading-relaxed text-slate-600 dark:text-slate-400 text-[11px] max-w-2xl">
                  O sistema está operando de forma autônoma. O gerenciamento centralizado de acessos está temporariamente indisponível para novos convites ou alterações, mas todos os seus dados continuam seguros e salvos localmente.
                </p>
              </div>
            </div>
            
            <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-end">
              <button 
                onClick={() => {
                  localStorage.setItem('st_simulate_online', 'true');
                  window.location.reload();
                }}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-[11px] uppercase tracking-wider transition cursor-pointer flex items-center gap-1.5 shadow-sm"
              >
                <Wifi className="h-3.5 w-3.5" />
                Simular Sede Online
              </button>

              <button 
                onClick={handleManualReconnect} 
                disabled={loading}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white dark:text-slate-200 rounded-xl font-bold text-[11px] uppercase tracking-wider transition cursor-pointer flex items-center gap-1.5 shadow-sm"
              >
                {loading ? <RefreshCw className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
                Tentar Reconectar
              </button>
              
              <button 
                onClick={() => setShowDetails(!showDetails)}
                className="px-3 py-2 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-xl font-bold text-[11px] text-slate-600 dark:text-slate-400 uppercase tracking-wider transition cursor-pointer flex items-center gap-1"
              >
                {showDetails ? (
                  <>
                    Ocultar Detalhes
                    <ChevronUp className="h-3.5 w-3.5" />
                  </>
                ) : (
                  <>
                    Ver Detalhes
                    <ChevronDown className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Status Indicators do ERP */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 pt-1">
            <div className="p-2.5 bg-emerald-500/5 border border-emerald-500/10 rounded-xl flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span className="font-bold text-[10px] uppercase text-emerald-800 dark:text-emerald-400">Financeiro Normal</span>
            </div>
            <div className="p-2.5 bg-emerald-500/5 border border-emerald-500/10 rounded-xl flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span className="font-bold text-[10px] uppercase text-emerald-800 dark:text-emerald-400">Patrimônio Normal</span>
            </div>
            <div className="p-2.5 bg-emerald-500/5 border border-emerald-500/10 rounded-xl flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span className="font-bold text-[10px] uppercase text-emerald-800 dark:text-emerald-400">Relatórios Normais</span>
            </div>
            <div className="p-2.5 bg-amber-500/5 border border-amber-500/10 rounded-xl flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
              <span className="font-bold text-[10px] uppercase text-amber-800 dark:text-amber-400">Acessos Protegidos</span>
            </div>
          </div>

          {/* Painel Avançado Expandível (Animação Framer Motion) */}
          <motion.div
            initial={false}
            animate={{ height: showDetails ? 'auto' : 0, opacity: showDetails ? 1 : 0 }}
            transition={{ duration: 0.25, ease: 'easeInOut' }}
            className="overflow-hidden"
          >
            <div className="border-t border-slate-200/50 dark:border-slate-800/50 pt-4 mt-2 space-y-4">
              {/* Painel de Saúde do Servidor */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white/40 dark:bg-slate-900/40 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 text-[11px]">
                <div className="space-y-0.5">
                  <p className="font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider text-[9px]">Estado da Conexão</p>
                  <div className="flex items-center gap-1.5 font-extrabold text-red-500 dark:text-red-400">
                    <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
                    Offline (Contingência)
                  </div>
                </div>
                <div className="space-y-0.5">
                  <p className="font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider text-[9px]">Latência</p>
                  <p className="font-mono font-extrabold text-slate-700 dark:text-slate-200">
                    {latency !== null ? `${latency}ms` : 'Aguardando Sinal'}
                  </p>
                </div>
                <div className="space-y-0.5">
                  <p className="font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider text-[9px]">Última Sincronização</p>
                  <p className="font-bold text-slate-700 dark:text-slate-200">
                    {lastSyncTime || 'Nenhuma nesta sessão'}
                  </p>
                </div>
                <div className="space-y-0.5">
                  <p className="font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider text-[9px]">Tempo Operando Offline</p>
                  <div className="font-mono font-extrabold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                    <RefreshCw className="h-3 w-3 animate-spin text-amber-500" />
                    {contingencyElapsed}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Histórico da última reconexão */}
                <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <p className="font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[9px] flex items-center gap-1">
                    ⚡ Histórico das Tentativas de Reconexão
                  </p>
                  {reconnectHistory.length === 0 ? (
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 italic">
                      Nenhuma tentativa realizada ainda. O sistema testará a cada 30s automaticamente.
                    </p>
                  ) : (
                    <ul className="space-y-1 font-mono text-[9px] text-slate-600 dark:text-slate-400">
                      {reconnectHistory.map((item, index) => (
                        <li key={index} className="flex items-center gap-1.5 border-b border-slate-100 dark:border-slate-800/40 pb-1 last:border-0 last:pb-0">
                          <span className="text-amber-500">▶</span>
                          {item}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Logs de auditoria resumidos */}
                <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <p className="font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[9px] flex items-center gap-1">
                    📋 Logs de Segurança & Contingência Recentes
                  </p>
                  {getRecentAuditLogs().length === 0 ? (
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 italic">
                      Nenhum evento registrado nesta sessão local.
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                      {getRecentAuditLogs().map((log: any, idx: number) => (
                        <div key={idx} className="text-[9px] font-mono leading-relaxed text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800/40 pb-1 last:border-0 last:pb-0">
                          <span className="font-bold text-amber-600 dark:text-amber-500">[{log.hora}]</span>{' '}
                          {log.acao}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}

      {/* Notifications */}
      {incompleteCount > 0 && (
        <div className="p-4 bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300 text-xs rounded-2xl flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <div>
            <p className="font-bold">Aviso de Integridade: Listagem Incompleta</p>
            <p className="text-[11px] leading-relaxed text-amber-700 dark:text-amber-400">
              {incompleteCount} registro(s) retornado(s) pelo servidor foram ocultados por inconsistência de dados (perfil ou congregação não reconhecidos no modelo institucional).
            </p>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 bg-red-500/10 border border-red-500/20 text-red-700 dark:text-red-400 text-xs rounded-2xl flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-xs rounded-2xl flex items-start gap-2.5">
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Sub Tabs Toggle */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 gap-4">
        <button
          onClick={() => { setActiveSubTab('users'); setErrorMsg(null); setSuccessMsg(null); }}
          className={`pb-3 text-xs font-black uppercase tracking-wider border-b-2 transition cursor-pointer ${
            activeSubTab === 'users'
              ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          Contas do Sistema ({isLocalMode ? 'Não Carregada' : users.length})
        </button>
        {canManageUsers && (
          <button
            onClick={() => { setActiveSubTab('invite'); setErrorMsg(null); setSuccessMsg(null); }}
            className={`pb-3 text-xs font-black uppercase tracking-wider border-b-2 transition cursor-pointer ${
              activeSubTab === 'invite'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            Emitir Novo Convite Sede
          </button>
        )}
      </div>

      {/* 1. USERS LIST & HOMOLOGATION */}
      {activeSubTab === 'users' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/40 text-slate-400 font-bold border-b border-slate-200 dark:border-slate-800">
                  <th className="p-4">Operador</th>
                  <th className="p-4">Cargo / Perfil</th>
                  <th className="p-4">Filial Alocada</th>
                  <th className="p-4 text-center">Status</th>
                  <th className="p-4 text-right">Ações de Governança</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {isLocalMode && users.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-500 dark:text-slate-400 italic">
                      Lista de contas não carregada (Servidor de governança indisponível ou em modo offline). Operações administrativas desabilitadas.
                    </td>
                  </tr>
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-500 dark:text-slate-400 italic">
                      Nenhuma conta cadastrada.
                    </td>
                  </tr>
                ) : users.map((u) => {
                  const isPendente = u.ativo === false && u.id.startsWith('user_') && !['user_01', 'user_02', 'user_03', 'user_04', 'user_05'].includes(u.id);
                  const isSede = u.filialId === 'SEDE';
                  const matchedFilial = filiaisList.find((f: any) => f.id === u.filialId) || listFiliais.find(f => f.id === u.filialId);
                  
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition-colors">
                      <td className="p-4">
                        <div className="flex items-center gap-3">
                          <div className="h-8 w-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold flex items-center justify-center">
                            {u.name.charAt(0)}
                          </div>
                          <div>
                            <p className="font-bold text-slate-900 dark:text-slate-100">{u.name}</p>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">{u.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="p-4">
                        <span className={`inline-flex items-center gap-1 font-extrabold text-[10px] uppercase px-2 py-0.5 rounded ${
                          u.role === 'ADMIN' ? 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20' :
                          u.role === 'PASTOR' ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20' :
                          u.role === 'DIRIGENTE_LOCAL' ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20' :
                          u.role === 'SEGUNDO_TESOUREIRO' ? 'bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20' :
                          'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                        }`}>
                          {u.role === 'ADMIN' ? 'Admin Geral / TI (Sede)' :
                           u.role === 'PASTOR' ? 'Pr. Presidente (Sede)' :
                           u.role === 'DIRIGENTE_LOCAL' ? 'Dirigente da Congregação' :
                           u.role === 'SEGUNDO_TESOUREIRO' ? (u.filialId === 'SEDE' ? '2º Tesoureiro da Sede' : '2º Tesoureiro da Congregação') :
                           (u.filialId === 'SEDE' ? '1º Tesoureiro da Sede' : '1º Tesoureiro da Congregação')}
                        </span>
                      </td>
                      <td className="p-4 font-bold text-slate-700 dark:text-slate-300">
                        {matchedFilial ? matchedFilial.name : u.filialId}
                      </td>
                      <td className="p-4 text-center">
                        {!u.statusAtivoConhecido ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-full">
                            <AlertCircle className="h-3 w-3" />
                            Status não comprovado
                          </span>
                        ) : u.ativo ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-full">
                            <Check className="h-3 w-3" />
                            Ativo
                          </span>
                        ) : isPendente ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-full animate-pulse">
                            <AlertCircle className="h-3 w-3" />
                            Aguardando Homologação
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-bold bg-slate-500/10 text-slate-500 dark:text-slate-400 rounded-full">
                            <Ban className="h-3 w-3" />
                            Inativo
                          </span>
                        )}
                      </td>
                      <td className="p-4 text-right">
                        {!canManageUsers ? (
                          <span className="text-[10px] text-slate-400 italic">Somente Leitura</span>
                        ) : u.email === currentUser.email ? (
                          <span className="text-[10px] text-slate-400 italic">Sua Conta</span>
                        ) : !u.statusAtivoConhecido ? (
                          <span className="text-[10px] text-amber-600 italic">Consulte a Sede</span>
                        ) : !u.ativo ? (
                          <div className="flex flex-col items-end gap-1">
                            <button
                              onClick={() => handleToggleActive(u.id, u.ativo || false, true)}
                              className={`px-3 py-1.5 font-bold text-[11px] rounded-xl transition shadow-sm flex items-center gap-1 cursor-pointer ${
                                isLocalMode
                                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700 cursor-not-allowed'
                                  : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              }`}
                              title={isLocalMode ? 'Homologação suspensa temporariamente no Modo de Contingência Local' : undefined}
                            >
                              {isLocalMode && <Lock className="h-3.5 w-3.5 text-amber-500 mr-0.5" />}
                              {isPendente ? 'Homologar & Ativar' : 'Ativar Acesso'}
                            </button>
                            {isLocalMode && (
                              <span className="text-[9px] text-amber-600 dark:text-amber-400 font-medium">Bloqueado em contingência</span>
                            )}
                          </div>
                        ) : (
                          <div className="flex flex-col items-end gap-1">
                            <button
                              onClick={() => handleToggleActive(u.id, u.ativo || false, false)}
                              className={`px-3 py-1.5 font-bold text-[11px] rounded-xl border transition flex items-center gap-1 cursor-pointer ${
                                isLocalMode
                                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-700 cursor-not-allowed'
                                  : 'bg-slate-100 hover:bg-red-500/10 text-slate-600 hover:text-red-500 hover:border-red-500/20 dark:border-slate-800 dark:bg-slate-800'
                              }`}
                              title={isLocalMode ? 'Desativação suspensa temporariamente no Modo de Contingência Local' : undefined}
                            >
                              {isLocalMode && <Lock className="h-3.5 w-3.5 text-amber-500 mr-0.5" />}
                              Desativar Acesso
                            </button>
                            {isLocalMode && (
                              <span className="text-[9px] text-amber-600 dark:text-amber-400 font-medium">Bloqueado em contingência</span>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. EMIT NEW INVITATION */}
      {activeSubTab === 'invite' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Create Form */}
          <form onSubmit={handleCreateInvite} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4 shadow-sm">
            <h3 className="text-sm font-black text-slate-900 dark:text-slate-100 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-3">
              <UserPlus className="h-4 w-4 text-indigo-600" />
              Parâmetros de Convite Individual
            </h3>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block">E-mail do Destinatário</label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                  <Mail className="h-4 w-4" />
                </span>
                <input
                  type="email"
                  placeholder="pastor.filial@adbras.org.br"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-slate-100"
                  required
                />
              </div>
              <p className="text-[10px] text-slate-400">
                O convite será vinculado a este e-mail corporativo. O registro só será autorizado se o usuário informar o mesmo e-mail.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block">Perfil / Cargo Autorizado</label>
                <select
                  value={
                    inviteRole === 'ADMIN' ? 'ADMIN' :
                    inviteRole === 'PASTOR' ? 'PASTOR' :
                    inviteRole === 'DIRIGENTE_LOCAL' ? 'DIRIGENTE_LOCAL' :
                    (inviteRole === 'SEGUNDO_TESOUREIRO' && inviteFilialId === 'SEDE') ? 'SEGUNDO_TESOUREIRO_GERAL' :
                    (inviteRole === 'SEGUNDO_TESOUREIRO') ? 'SEGUNDO_TESOUREIRO_LOCAL' :
                    (inviteRole === 'TESOUREIRO' && inviteFilialId === 'SEDE') ? 'TESOUREIRO_GERAL' :
                    'TESOUREIRO_LOCAL'
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'ADMIN') {
                      setInviteRole('ADMIN');
                      setInviteFilialId('SEDE');
                    } else if (val === 'PASTOR') {
                      setInviteRole('PASTOR');
                      setInviteFilialId('SEDE');
                    } else if (val === 'TESOUREIRO_GERAL') {
                      setInviteRole('TESOUREIRO');
                      setInviteFilialId('SEDE');
                    } else if (val === 'SEGUNDO_TESOUREIRO_GERAL') {
                      setInviteRole('SEGUNDO_TESOUREIRO');
                      setInviteFilialId('SEDE');
                    } else if (val === 'DIRIGENTE_LOCAL') {
                      setInviteRole('DIRIGENTE_LOCAL');
                      if (inviteFilialId === 'SEDE') setInviteFilialId('FILIAL_01');
                    } else if (val === 'TESOUREIRO_LOCAL') {
                      setInviteRole('TESOUREIRO');
                      if (inviteFilialId === 'SEDE') setInviteFilialId('FILIAL_01');
                    } else if (val === 'SEGUNDO_TESOUREIRO_LOCAL') {
                      setInviteRole('SEGUNDO_TESOUREIRO');
                      if (inviteFilialId === 'SEDE') setInviteFilialId('FILIAL_01');
                    }
                  }}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                >
                  {currentUser.role === 'ADMIN' && <option value="ADMIN">Administrador / TI (Sede)</option>}
                  <option value="PASTOR">Pr. Presidente (Sede)</option>
                  <option value="TESOUREIRO_GERAL">1º Tesoureiro da Sede</option>
                  <option value="SEGUNDO_TESOUREIRO_GERAL">2º Tesoureiro da Sede</option>
                  <option value="DIRIGENTE_LOCAL">Dirigente da Congregação</option>
                  <option value="TESOUREIRO_LOCAL">1º Tesoureiro da Congregação</option>
                  <option value="SEGUNDO_TESOUREIRO_LOCAL">2º Tesoureiro da Congregação</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block">Filial / Unidade Autorizada</label>
                <select
                  value={inviteFilialId}
                  onChange={(e) => {
                    const newFilial = e.target.value;
                    setInviteFilialId(newFilial);
                    // Ajustar papel se houver incompatibilidade explícita
                    if (newFilial === 'SEDE' && inviteRole === 'DIRIGENTE_LOCAL') {
                      setInviteRole('ADMIN');
                    }
                  }}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {listFiliais.map(f => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
              </div>
            </div>

            {isLocalMode && (
              <div className="p-3 bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 text-xs rounded-2xl flex items-start gap-2.5">
                <Lock className="h-4 w-4 shrink-0 mt-0.5 text-amber-500" />
                <div className="space-y-1">
                  <p className="font-extrabold text-[10px] uppercase tracking-wider">Envio Suspenso em Contingência</p>
                  <p className="text-[10px] leading-relaxed">
                    A criação de convites de acesso exige autoridade síncrona do servidor Sede e foi temporariamente suspensa por razões de alta segurança.
                  </p>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className={`w-full font-bold py-3 px-4 rounded-xl text-sm shadow-md transition-all flex items-center justify-center gap-2 ${
                isLocalMode
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-200/50 dark:hover:bg-slate-800/80'
                  : 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer'
              }`}
            >
              {isLocalMode ? (
                <>
                  <Lock className="h-4 w-4 text-slate-400 dark:text-slate-500" />
                  Geração Bloqueada (Modo Local)
                </>
              ) : loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                'Emitir Convite Criptografado'
              )}
            </button>
          </form>

          {/* Result Output (Only shown once!) */}
          <div className="bg-slate-950 border border-slate-850 rounded-3xl p-6 text-white space-y-4 shadow-xl relative overflow-hidden flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5 border-b border-slate-800 pb-3">
                <ShieldCheck className="h-4 w-4 text-emerald-500" />
                Painel de Emissão de Credenciais
              </h3>

              {generatedInvite ? (
                <div className="space-y-4 mt-2">
                  <div className="p-3 bg-amber-500/10 border border-amber-500/20 text-amber-400 text-[11px] rounded-2xl">
                    ⚠️ <strong>ATENÇÃO DE SEGURANÇA:</strong> O token abaixo é gerado sob criptografia de mão única (SHA-256). O texto claro <strong>não é salvo no banco de dados</strong> e será exibido <strong>apenas esta única vez</strong>. Copie-o com cuidado.
                  </div>

                  <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl flex items-center justify-between gap-3">
                    <div className="font-mono text-emerald-400 text-sm font-bold tracking-wider select-all truncate">
                      {generatedInvite.rawToken}
                    </div>
                    <button
                      onClick={handleCopyLink}
                      className="p-2 bg-slate-800 hover:bg-slate-700 rounded-lg text-slate-300 hover:text-white transition cursor-pointer"
                      title="Copiar token"
                    >
                      {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                    </button>
                  </div>

                  <div className="text-[11px] text-slate-400 space-y-1">
                    <p>• <strong>Ambiente:</strong> <span className="text-indigo-400 font-bold">{generatedInvite.environment || 'HML'}</span></p>
                    <p>• <strong>Validade:</strong> 24 Horas (Expira em: {new Date(generatedInvite.expiresAt).toLocaleDateString()} {new Date(generatedInvite.expiresAt).toLocaleTimeString()})</p>
                    <p>• <strong>Destinatário:</strong> Vincular ao e-mail informado no formulário.</p>
                  </div>
                </div>
              ) : (
                <div className="h-48 flex flex-col items-center justify-center text-slate-500 text-xs text-center space-y-2">
                  <UserPlus className="h-8 w-8 text-slate-700 animate-pulse" />
                  <p>Preencha os dados e gere um convite seguro.</p>
                </div>
              )}
            </div>

            {generatedInvite && (
              <div className="p-3.5 bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-[10px] rounded-2xl leading-relaxed mt-4">
                <strong>Como o usuário faz para se cadastrar?</strong> Ele deve acessar a tela de login do ERP, clicar em "Registrar com Convite", informar o e-mail de destinatário autorizado e colar este Token seguro.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Institutional contingency block modal */}
      {showBlockedModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl text-center space-y-4"
          >
            <div className="mx-auto h-12 w-12 bg-amber-500/10 rounded-full flex items-center justify-center text-amber-500">
              <Lock className="h-6 w-6 text-amber-600" />
            </div>
            
            <div className="space-y-2">
              <h3 className="text-base font-black text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                Operação Administrativa Protegida
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold italic">
                Ação afetada: {blockedAction}
              </p>
              <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed pt-2 text-justify">
                <p>
                  O sistema encontra-se operando em Modo Local de Contingência.
                </p>
                <p>
                  Para preservar a integridade da base institucional da Sede, esta operação foi temporariamente suspensa.
                </p>
                <p>
                  Assim que a comunicação com o servidor for restabelecida, esta funcionalidade será liberada automaticamente.
                </p>
              </div>
            </div>

            <button
              onClick={() => setShowBlockedModal(false)}
              className="w-full bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:hover:bg-slate-200 dark:text-slate-900 font-bold py-2.5 px-4 rounded-xl text-xs uppercase tracking-wider transition cursor-pointer"
            >
              Entendido
            </button>
          </motion.div>
        </div>
      )}
    </div>
  );
}
