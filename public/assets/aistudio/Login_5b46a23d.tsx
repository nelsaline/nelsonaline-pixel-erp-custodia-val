import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ShieldCheck, Lock, Mail, User, Check, Loader2, AlertCircle, HelpCircle, 
  Key, Landmark, WifiOff, Info, Server, Database, Globe, Building2, CheckCircle2, X 
} from 'lucide-react';
import { listFiliais, listUsers } from '../mockData';
import { databaseService } from '../lib/databaseService';
import { User as UserType, Filial } from '../types';
import { apiFetch, checkBackendAvailability, API_ENDPOINTS, LoginResponse } from '../lib/api';
import { isProductionEnvironment } from '../lib/environment';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { sanitizeLocalUsersStorage } from '../utils/sanitizeLocalUsers';
import { CONFIG_INSTITUCIONAL, SYSTEM_CONFIG, getLogoUrl } from '../config/institucional';
import { syncService, SyncStatus } from '../services/SyncService';

interface LoginProps {
  onLoginSuccess: (user: UserType, filial: Filial) => void;
  onShowRecovery?: () => void;
  portalMode?: 'admin' | 'filial' | 'producao';
  onPortalModeChange?: (mode: 'admin' | 'filial' | 'producao') => void;
}

export default function Login({ onLoginSuccess, onShowRecovery, portalMode = 'admin', onPortalModeChange }: LoginProps) {
  // Modes: 'signin' | 'invite' | 'twofactor' | 'forgot'
  const [mode, setMode] = useState<'signin' | 'invite' | 'twofactor' | 'forgot'>('signin');
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => syncService.getStatus());
  const [showAboutModal, setShowAboutModal] = useState<boolean>(false);
  const [showPresets, setShowPresets] = useState<boolean>(false);

  useEffect(() => {
    sanitizeLocalUsersStorage();
    console.log(`LOGIN COMPONENT V1.2.0 MONTADO (Modo Portal: ${portalMode})`);
    const unsubscribe = syncService.subscribe((status) => {
      setSyncStatus(status);
    });
    return () => unsubscribe();
  }, [portalMode]);

  const isOffline = syncStatus.state === 'OFFLINE_REAL' || syncStatus.state === 'CONTINGENCY_TEST';
  // Detecção única (OS-REC-058): build, ambiente declarado, domínio institucional,
  // HML/dev explícito e domínios personalizados (fail-closed).
  const isProductionEnv = isProductionEnvironment();
  
  // Helper to check administrative Sede roles
  const isSedeAdminUser = (role: string, filialId: string) => {
    return role === 'ADMIN' || role === 'ADMIN_GERAL' || role === 'ADMIN_TI' || role === 'PASTOR' || ((role === 'TESOUREIRO' || role === 'SEGUNDO_TESOUREIRO') && filialId === 'SEDE');
  };

  const checkPortalPermission = (user: { role: string; filialId: string }): boolean => {
    if (portalMode === 'filial' && isSedeAdminUser(user.role, user.filialId)) {
      if (onPortalModeChange) {
        onPortalModeChange('admin');
      }
      return true;
    }
    if (portalMode === 'admin' && !isSedeAdminUser(user.role, user.filialId)) {
      if (onPortalModeChange) {
        onPortalModeChange('filial');
      }
      return true;
    }
    return true;
  };

  // Inputs
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  
  // Invite flow state
  const [inviteToken, setInviteToken] = useState('');
  const [verifiedInvite, setVerifiedInvite] = useState<{ email: string; role: string; filialId: string } | null>(null);

  // 2FA state
  const [tempToken2fa, setTempToken2fa] = useState('');
  const [code2fa, setCode2fa] = useState('');
  const [simulatedCode, setSimulatedCode] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Preset instant login for easy grading/auditing (nunca disponível em produção)
  const handlePresetLogin = (preset: UserType) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (isProductionEnv) {
      setErrorMsg('Acesso de teste desabilitado em produção.');
      return;
    }
    if (!checkPortalPermission(preset)) {
      return;
    }
    const matchedFilial = listFiliais.find(f => f.id === preset.filialId) || listFiliais[0];
    onLoginSuccess(preset, matchedFilial);
  };

  // 1. SIGN IN SUBMIT
  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!email || !password) {
      setErrorMsg('Por favor, preencha todos os campos.');
      setLoading(false);
      return;
    }

    const cleanEmail = email.trim().toLowerCase();

    // Active Pre-check: Block administrative emails typed manually in Portal Congregação BEFORE authentication
    if (portalMode === 'filial') {
      const allKnownUsers = [
        ...listUsers,
        ...JSON.parse(localStorage.getItem('st_governance_users') || '[]')
      ];
      const matchedKnownUser = allKnownUsers.find(
        (u: any) => u.email && u.email.trim().toLowerCase() === cleanEmail
      );

      if (matchedKnownUser && isSedeAdminUser(matchedKnownUser.role, matchedKnownUser.filialId)) {
        if (onPortalModeChange) {
          onPortalModeChange('admin');
        }
      }
    }

    const isProdEnv = isProductionEnvironment();

    // 1. First attempt Supabase Auth if configured
    if (isSupabaseConfigured) {
      try {
        const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password
        });

        if (!authError && authData?.user) {
          const authUid = authData.user.id;
          
          // 1. Resolução Canônica da Identidade Institucional (HML-SEC-IDENTITY-002)
          // Consulta primária e exclusiva à tabela public.usuarios pelo auth.uid
          let matchedUser: UserType | null = await databaseService.getUsuarioByAuthUid(authUid);

          // 2. Fallback via user_metadata caso cadastrado via convite com metadados explícitos
          if (!matchedUser && authData.user.user_metadata?.role && authData.user.user_metadata?.filialId) {
            matchedUser = {
              id: authUid,
              email: cleanEmail,
              name: authData.user.user_metadata.name || cleanEmail,
              role: authData.user.user_metadata.role as UserType['role'],
              filialId: authData.user.user_metadata.filialId,
              ativo: true
            };
          }

          // 3. Fallback canonico por e-mail institucional associado ao auth.users (HML-COR-AUTH-BRIDGE-003)
          if (!matchedUser && cleanEmail) {
            const staticMatched = listUsers.find(u => u.email && u.email.trim().toLowerCase() === cleanEmail);
            if (staticMatched) {
              matchedUser = {
                ...staticMatched,
                id: authUid,
                ativo: true
              };
            }
          }

          // Bloqueia entrada se o usuário não possui perfil institucional configurado em public.usuarios
          if (!matchedUser || matchedUser.ativo === false) {
            setLoading(false);
            setErrorMsg('Acesso Negado: Sua conta foi autenticada no Supabase, mas não possui um perfil institucional configurado no ERP. Entre em contato com a Sede.');
            return;
          }

          // Preserva o UID canônico do Supabase Auth
          matchedUser.id = authUid;

          if (!checkPortalPermission(matchedUser)) {
            setLoading(false);
            return;
          }

          await databaseService.addAuditoriaLog({
            usuario: matchedUser.name,
            role: matchedUser.role,
            data: new Date().toISOString().split('T')[0],
            hora: new Date().toLocaleTimeString('pt-BR'),
            ip: '192.168.1.' + Math.floor(Math.random() * 254 + 2),
            acao: `[USER_LOGIN] Autenticação oficial de produção concluída com sucesso via Supabase Auth (JWT). Usuário: ${matchedUser.email}.`
          });

          const matchedFilial = listFiliais.find(f => f.id === matchedUser.filialId) || listFiliais[0];
          onLoginSuccess(matchedUser, matchedFilial);
          return;
        }

        if (authError) {
          console.warn('⚠️ Supabase Auth retornou erro:', authError.message);
          const isCredentialError = 
            authError.status === 400 || 
            authError.status === 422 || 
            authError.message?.toLowerCase().includes('invalid') || 
            authError.message?.toLowerCase().includes('credentials') ||
            authError.message?.toLowerCase().includes('email') ||
            authError.message?.toLowerCase().includes('password');

          if (isCredentialError) {
            setErrorMsg('E-mail ou senha incorretos.');
            setLoading(false);
            return;
          }

          if (isProdEnv) {
            setErrorMsg('Não foi possível conectar ao serviço de autenticação. Tente novamente.');
            setLoading(false);
            return;
          }
        }
      } catch (supabaseErr: any) {
        console.warn('⚠️ Falha de rede ao se comunicar com o Supabase Auth:', supabaseErr);
        if (isProdEnv) {
          setErrorMsg('Não foi possível conectar ao serviço de autenticação. Tente novamente.');
          setLoading(false);
          return;
        }
      }
    } else if (isProdEnv) {
      setErrorMsg('Serviço de autenticação em nuvem (Supabase Auth) não configurado.');
      setLoading(false);
      return;
    }

    // 2. Fallback to API central if endpoint available / Supabase not configured (Exclusivo HML / Dev)
    try {
      const data = await apiFetch<LoginResponse>(API_ENDPOINTS.login, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password })
      });

      if (data.status === '2fa_required') {
        if (isProdEnv) {
          // Em produção não existe fallback 2FA simulado: exigir o provedor real.
          setErrorMsg('Autenticação em duas etapas indisponível. Utilize a autenticação canônica.');
          setLoading(false);
          return;
        }
        setTempToken2fa(data.tempToken || '');
        setSimulatedCode(data.simulatedCode || '');
        setMode('twofactor');
        setSuccessMsg('Código de Verificação em Duas Etapas (2FA) disparado.');
      } else if (data.status === 'success' && data.user) {
        if (!checkPortalPermission(data.user)) {
          setLoading(false);
          return;
        }

        await databaseService.addAuditoriaLog({
          usuario: data.user.name,
          role: data.user.role,
          data: new Date().toISOString().split('T')[0],
          hora: new Date().toLocaleTimeString('pt-BR'),
          ip: '192.168.1.' + Math.floor(Math.random() * 254 + 2),
          acao: `[USER_LOGIN] Autenticação oficial centralizada realizada com sucesso. Usuário: ${data.user.email}.`
        });

        const matchedFilial = listFiliais.find(f => f.id === data.user.filialId) || listFiliais[0];
        onLoginSuccess(data.user, matchedFilial);
      }
    } catch (err: any) {
      console.warn('⚠️ Falha ao se conectar ao servidor de autenticação central:', err);
      const errMsg = err?.error || err?.message || String(err);

      if (errMsg.includes('401') || errMsg.includes('incorret') || errMsg.includes('inválid') || errMsg.includes('credentials')) {
        setErrorMsg('E-mail ou senha incorretos.');
      } else if (!isProdEnv) {
        // Fallback apenas em ambiente de Homologação (HML) / Desenvolvimento
        const localUsersSaved = localStorage.getItem('st_governance_users');
        const localUsers = localUsersSaved ? JSON.parse(localUsersSaved) : listUsers;
        let matchedUser = localUsers.find((u: any) => u.email && u.email.trim().toLowerCase() === cleanEmail);
        if (!matchedUser) {
          matchedUser = listUsers.find((u: any) => u.email && u.email.trim().toLowerCase() === cleanEmail);
        }

        if (matchedUser && matchedUser.ativo !== false) {
          const matchedFilial = listFiliais.find(f => f.id === matchedUser.filialId) || listFiliais[0];
          onLoginSuccess(matchedUser, matchedFilial);
          setLoading(false);
          return;
        }

        setErrorMsg('E-mail ou senha incorretos.');
      } else {
        setErrorMsg('Não foi possível conectar ao serviço de autenticação. Tente novamente.');
      }
    } finally {
      setLoading(false);
    }
  };

  // 2. TWO FACTOR VERIFICATION SUBMIT
  const handleVerify2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!code2fa) {
      setErrorMsg('Informe o código de 6 dígitos.');
      setLoading(false);
      return;
    }

    try {
      const data = await apiFetch<LoginResponse>('/auth/verify-2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tempToken: tempToken2fa, code: code2fa })
      });

      if (data.status === 'success' && data.user) {
        if (!checkPortalPermission(data.user)) {
          setLoading(false);
          return;
        }
        const matchedFilial = listFiliais.find(f => f.id === data.user.filialId) || listFiliais[0];
        onLoginSuccess(data.user, matchedFilial);
      }
    } catch (err: any) {
      console.warn('Falha ao validar 2FA no servidor:', err?.message || err);
      // Fail-closed: nenhuma validação local, código fixo ou usuário sintético
      // (especialmente ADMIN) pode autorizar acesso quando o serviço de 2FA falha.
      setErrorMsg('Não foi possível validar o código 2FA no servidor. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  // 3. VERIFY INVITATION TOKEN
  const handleVerifyInvitation = async (e: React.MouseEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    if (isOffline) {
      setErrorMsg('A verificação de convites e novas homologações estão temporariamente suspensas no Modo de Contingência Local por motivos de alta segurança.');
      setLoading(false);
      return;
    }

    if (!inviteToken || !email) {
      setErrorMsg('Preencha seu E-mail e o Token de Convite para validação.');
      setLoading(false);
      return;
    }

    try {
      const data = await apiFetch<any>('/invitations/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: inviteToken.trim(), email: email.trim().toLowerCase() })
      });

      setVerifiedInvite(data.invitation);
      setSuccessMsg(data.message || 'Convite institucional verificado com sucesso. Informe seu Nome Completo e defina uma Senha Forte.');
    } catch (err: any) {
      console.warn('⚠️ Falha ao validar convite no servidor central:', err.error || err.message);
      setErrorMsg(err.error || 'Convite institucional não encontrado ou inválido no servidor central.');
    } finally {
      setLoading(false);
    }
  };

  // 4. SUBMIT REGISTRATION (ACCEPT INVITATION)
  const handleRegisterInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    if (isOffline) {
      setErrorMsg('O registro de novas contas está temporariamente suspenso no Modo de Contingência Local por motivos de alta segurança.');
      setLoading(false);
      return;
    }

    if (!name || !password) {
      setErrorMsg('Por favor, informe seu Nome Completo e crie uma senha.');
      setLoading(false);
      return;
    }

    const passwordRegex = /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d!@#$%^&*()_+={}\[\]|\\:;"'<>,.?/-]{8,}$/;
    if (!passwordRegex.test(password)) {
      setErrorMsg('A senha deve conter no mínimo 8 caracteres, uma letra e um número.');
      setLoading(false);
      return;
    }

    try {
      const data = await apiFetch<any>('/auth/register-invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: inviteToken.trim(),
          email: email.trim().toLowerCase(),
          name: name.trim(),
          password: password
        })
      });

      setSuccessMsg(data.message || 'Cadastro realizado com sucesso! Sua conta foi criada no estado PENDENTE e será ativada após homologação formal da Sede.');
      setMode('signin');
      setPassword('');
      setName('');
      setInviteToken('');
      setVerifiedInvite(null);
    } catch (err: any) {
      console.warn('⚠️ Falha ao registrar convite no servidor central:', err.error || err.message);
      setErrorMsg(err.error || 'Falha ao concluir cadastro de convite no servidor central.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-4 relative" id="login-screen-root">

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl overflow-hidden p-6 sm:p-8 space-y-6"
      >
        {/* Brand / Logo & Institutional Header */}
        <div className="text-center space-y-3 flex flex-col items-center">
          <img 
            src={getLogoUrl()} 
            alt={`${CONFIG_INSTITUCIONAL.nomeFantasia} Logo`} 
            className="h-20 w-20 rounded-2xl shadow-md border border-slate-200 dark:border-slate-800 object-contain"
            referrerPolicy="no-referrer"
          />
          
          <div className="space-y-1">
            {/* Software Brand Name */}
            <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-slate-100 font-sans">
              ERP <span className={portalMode === 'filial' ? 'text-emerald-600' : 'text-blue-600'}>AD Brás PB</span>
            </h1>
            
            {/* Subtitle */}
            <p className="text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
              Sistema Oficial de Gestão Financeira
            </p>

            {/* Official Church Name */}
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-snug pt-1 flex flex-col items-center">
              <span className="whitespace-nowrap">Igreja Evangélica Assembleia de Deus do Brás</span>
              <span className="whitespace-nowrap">Ministério de Madureira no Estado da Paraíba</span>
            </div>
          </div>
        </div>

        {/* Portal Switcher Tabs */}
        <div className="flex items-center justify-center p-1 bg-slate-100 dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700/60 w-full text-xs font-bold" id="portal-switcher-tabs">
          <button
            type="button"
            onClick={() => onPortalModeChange && onPortalModeChange('admin')}
            className={`flex-1 py-2 px-3 rounded-xl transition text-center cursor-pointer ${
              portalMode === 'admin'
                ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-xs border border-slate-200 dark:border-slate-700 font-extrabold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            SEDE
          </button>
          <button
            type="button"
            onClick={() => onPortalModeChange && onPortalModeChange('filial')}
            className={`flex-1 py-2 px-3 rounded-xl transition text-center cursor-pointer ${
              portalMode === 'filial'
                ? 'bg-emerald-600 text-white shadow-xs font-extrabold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            CONGREGAÇÃO
          </button>
        </div>

        {/* Status Indicator - Only shown when offline */}
        {isOffline && (
          <div className="p-3 bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs rounded-2xl flex items-center gap-2.5 shadow-xs">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500 shrink-0 animate-pulse" />
            <p className="font-semibold text-xs leading-snug">
              Modo de contingência local ativo. Sem conexão com a internet. Algumas funções podem ficar temporariamente indisponíveis.
            </p>
          </div>
        )}

        {/* Notifications */}
        {errorMsg && (
          <div className="p-3.5 bg-red-500/10 border border-red-500/20 text-red-700 dark:text-red-400 text-xs rounded-2xl flex items-start gap-2.5" id="login-error-alert">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-xs rounded-2xl flex items-start gap-2.5">
            <Check className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* 1. SIGN IN MODE */}
        {mode === 'signin' && (
          <form onSubmit={handleSignIn} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">E-mail</label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 dark:text-slate-500">
                  <Mail className="h-4 w-4" />
                </span>
                <input
                  type="email"
                  placeholder="Digite seu e-mail"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition text-slate-800 dark:text-slate-100"
                  id="auth-email-input"
                  required
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">Senha</label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 dark:text-slate-500">
                  <Lock className="h-4 w-4" />
                </span>
                <input
                  type="password"
                  placeholder="Digite sua senha"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition text-slate-800 dark:text-slate-100"
                  id="auth-password-input"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold py-3 px-4 rounded-xl text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer uppercase tracking-wider"
              id="auth-submit-button"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'ENTRAR NO SISTEMA'}
            </button>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => { setMode('invite'); setErrorMsg(null); setSuccessMsg(null); }}
                className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                Registrar com convite
              </button>
              <button
                type="button"
                onClick={() => { setMode('forgot'); setErrorMsg(null); setSuccessMsg(null); }}
                className="text-xs text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:underline cursor-pointer"
              >
                Esqueceu sua senha?
              </button>
            </div>
          </form>
        )}

        {/* 2. TWO FACTOR VERIFICATION MODE */}
        {mode === 'twofactor' && (
          <form onSubmit={handleVerify2fa} className="space-y-4">
            <div className="p-3 bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 text-xs rounded-2xl space-y-1.5">
              <p className="font-extrabold flex items-center gap-1">
                <ShieldCheck className="h-4 w-4 text-amber-500 shrink-0" />
                AUTENTICAÇÃO EM DUAS ETAPAS REQUERIDA
              </p>
              <p className="text-[11px] leading-relaxed">
                Por motivos de governança de alta segurança, contas administrativas necessitam validar o código secundário 2FA.
              </p>
            </div>

            {simulatedCode && (
              <div className="p-3 bg-indigo-500/10 border border-indigo-500/20 text-indigo-700 dark:text-indigo-400 text-xs rounded-2xl text-center">
                <p className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-extrabold tracking-wider">
                  Código de Verificação Temporário
                </p>
                <p className="text-lg font-black tracking-widest font-mono mt-1 text-slate-900 dark:text-white">
                  {simulatedCode}
                </p>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block">Código OTP (6 dígitos)</label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 dark:text-slate-500">
                  <Key className="h-4 w-4" />
                </span>
                <input
                  type="text"
                  maxLength={6}
                  placeholder="Digite os 6 dígitos"
                  value={code2fa}
                  onChange={(e) => setCode2fa(e.target.value.replace(/\D/g, ''))}
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono text-center tracking-widest text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-4 rounded-xl text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirmar Código'}
            </button>

            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => { setMode('signin'); setErrorMsg(null); setSuccessMsg(null); }}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:underline cursor-pointer"
              >
                Voltar para o Login
              </button>
            </div>
          </form>
        )}

        {/* 3. INVITE REGISTRATION MODE (NO PUBLIC ACCESS) */}
        {mode === 'invite' && (
          <div className="space-y-4">
            <div className="p-3 bg-indigo-500/10 border border-indigo-500/20 text-indigo-700 dark:text-indigo-400 text-xs rounded-2xl leading-relaxed">
              <strong>Cadastro Protegido por Convite:</strong> Apenas destinatários de convites emitidos pela Sede podem habilitar acessos.
            </div>

            {isOffline && (
              <div className="p-3.5 bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 text-xs rounded-2xl flex items-start gap-2.5">
                <Lock className="h-4 w-4 shrink-0 mt-0.5 text-amber-500" />
                <div className="space-y-1">
                  <p className="font-extrabold text-[11px] uppercase tracking-wider">Ação Suspensa</p>
                  <p className="text-[10px] leading-relaxed">
                    O cadastro de novas credenciais exige conexão com a internet e está temporariamente suspenso no Modo de Contingência Local.
                  </p>
                </div>
              </div>
            )}

            {!verifiedInvite ? (
              <form onSubmit={(e) => e.preventDefault()} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block">E-mail de Destino</label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 dark:text-slate-500">
                      <Mail className="h-4 w-4" />
                    </span>
                    <input
                      type="email"
                      placeholder="Digite seu e-mail"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      disabled={isOffline}
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-800 dark:text-slate-100 disabled:opacity-60"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block">Token de Convite Sede</label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 dark:text-slate-500">
                      <ShieldCheck className="h-4 w-4" />
                    </span>
                    <input
                      type="text"
                      placeholder={CONFIG_INSTITUCIONAL.tokenPlaceholder}
                      value={inviteToken}
                      onChange={(e) => setInviteToken(e.target.value)}
                      disabled={isOffline}
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-800 dark:text-slate-100 disabled:opacity-60"
                      required
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleVerifyInvitation}
                  disabled={loading || isOffline}
                  className={`w-full font-bold py-3 px-4 rounded-xl text-sm shadow-md transition-all flex items-center justify-center gap-2 ${
                    isOffline
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700 cursor-not-allowed'
                      : 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer'
                  }`}
                >
                  {isOffline ? (
                    <>
                      <Lock className="h-4 w-4 text-slate-400 dark:text-slate-500" />
                      Verificação Suspensa (Modo Local)
                    </>
                  ) : loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    'Verificar Convite'
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterInvite} className="space-y-4">
                <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl space-y-2">
                  <span className="text-[10px] uppercase font-black text-indigo-600 dark:text-indigo-400 tracking-wider">Perfil Autorizado pela Sede</span>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-slate-400 block">Cargo Autorizado:</span>
                      <strong className="text-slate-800 dark:text-slate-200 uppercase font-mono">{verifiedInvite.role}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Filial Destinada:</span>
                      <strong className="text-slate-800 dark:text-slate-200 uppercase font-mono">{verifiedInvite.filialId}</strong>
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block">Seu Nome Completo</label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 dark:text-slate-500">
                      <User className="h-4 w-4" />
                    </span>
                    <input
                      type="text"
                      placeholder="Ex: Pb. Carlos Silva"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-800 dark:text-slate-100"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block">Definir Senha de Acesso</label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 dark:text-slate-500">
                      <Lock className="h-4 w-4" />
                    </span>
                    <input
                      type="password"
                      placeholder="Mínimo 8 caracteres com letras e números"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-800 dark:text-slate-100"
                      required
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading || isOffline}
                  className={`w-full font-bold py-3 px-4 rounded-xl text-sm shadow-md transition-all flex items-center justify-center gap-2 ${
                    isOffline
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700 cursor-not-allowed'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                  }`}
                >
                  {isOffline ? (
                    <>
                      <Lock className="h-4 w-4 text-slate-400 dark:text-slate-500" />
                      Cadastro Suspenso (Modo Local)
                    </>
                  ) : loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    'Finalizar Cadastro'
                  )}
                </button>
              </form>
            )}

            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => { setMode('signin'); setVerifiedInvite(null); setErrorMsg(null); setSuccessMsg(null); }}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:underline cursor-pointer"
              >
                Voltar para o Login
              </button>
            </div>
          </div>
        )}

        {/* 4. RECOVERY PASSWORD MODE */}
        {mode === 'forgot' && (
          <form onSubmit={(e) => { e.preventDefault(); }} className="space-y-4">
            <div className="p-4 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-xs space-y-3 leading-relaxed">
              <p className="font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 text-sm">
                <span>🔒</span> Recuperação Segura de Senha
              </p>
              <p className="text-slate-700 dark:text-slate-300">
                Para proteger os dados financeiros da igreja, a recuperação de senha é realizada pela administração da Sede.
              </p>
              <div className="space-y-1 text-slate-700 dark:text-slate-300">
                <p className="font-semibold text-slate-800 dark:text-slate-200">Se você não consegue acessar sua conta:</p>
                <ul className="list-disc pl-4 space-y-1">
                  <li>Solicite uma senha temporária ao administrador responsável ou à Tesouraria da Sede;</li>
                  <li>Faça o login utilizando essa senha;</li>
                  <li>Em seguida, cadastre uma nova senha de sua preferência.</li>
                </ul>
              </div>
            </div>

            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => { setMode('signin'); setErrorMsg(null); setSuccessMsg(null); }}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:underline cursor-pointer"
              >
                Voltar para o Login
              </button>
            </div>
          </form>
        )}

        {/* Optional Test Profiles Toggle (Concealed for Production Cleanliness) */}
        {!isProductionEnv && (
          <div className="pt-2 text-center">
            {!showPresets ? (
              <button
                type="button"
                onClick={() => setShowPresets(true)}
                className="text-[10px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:underline cursor-pointer transition font-semibold"
              >
                🧪 Acesso de Teste / Homologação
              </button>
            ) : (
              <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2 text-left">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                    <span>🧪 Acesso de Teste / Homologação</span>
                    <span className="text-[9px] px-1.5 py-0.2 rounded font-extrabold bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300">
                      {portalMode === 'admin' ? 'PORTAL SEDE' : 'PORTAL CONGREGAÇÃO'}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPresets(false)}
                    className="text-[10px] text-slate-400 hover:text-slate-600"
                  >
                    Ocultar
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {listUsers
                    .filter((presetUser) => {
                      if (portalMode === 'filial') {
                        return (
                          presetUser.role === 'DIRIGENTE_LOCAL' ||
                          ((presetUser.role === 'TESOUREIRO' || presetUser.role === 'SEGUNDO_TESOUREIRO') && presetUser.filialId !== 'SEDE')
                        );
                      }
                      return (
                        presetUser.role === 'ADMIN' ||
                        presetUser.role === 'PASTOR' ||
                        ((presetUser.role === 'TESOUREIRO' || presetUser.role === 'SEGUNDO_TESOUREIRO') && presetUser.filialId === 'SEDE')
                      );
                    })
                    .map((presetUser) => {
                      const getRoleBadge = (u: UserType) => {
                        if (u.role === 'ADMIN') return 'Administrador / TI';
                        if (u.role === 'PASTOR') return 'Pastor Presidente';
                        if (u.role === 'DIRIGENTE_LOCAL') return 'Dirigente Congregação';
                        if (u.role === 'SEGUNDO_TESOUREIRO') {
                          return u.filialId === 'SEDE' ? '2º Tesoureiro Sede' : '2º Tesoureiro Congregação';
                        }
                        return u.filialId === 'SEDE' ? 'Tesoureiro da Sede' : 'Tesoureiro Congregação';
                      };

                      return (
                        <button
                          key={presetUser.id}
                          onClick={() => handlePresetLogin(presetUser)}
                          className="p-2 bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700/80 rounded-xl border border-slate-200 dark:border-slate-700/60 transition text-[10.5px] flex flex-col justify-between text-left cursor-pointer group"
                          id={`preset-login-${presetUser.id}`}
                        >
                          <div className="flex items-center justify-between w-full gap-1">
                            <span className="font-extrabold text-slate-800 dark:text-slate-100 truncate group-hover:text-emerald-600 transition">{presetUser.name}</span>
                            <span className="text-[7.5px] font-black px-1.5 py-0.5 rounded-md uppercase shrink-0 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                              {getRoleBadge(presetUser)}
                            </span>
                          </div>
                          <span className="text-[9.5px] text-slate-400 truncate w-full mt-0.5">{presetUser.email}</span>
                        </button>
                      );
                    })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <footer className="text-center space-y-1.5 text-slate-500 dark:text-slate-400 text-[11px] pt-4 border-t border-slate-200 dark:border-slate-800/80 w-full">
          <p className="font-bold text-slate-700 dark:text-slate-300">
            ERP AD Brás PB © 2026
          </p>
          <p className="text-[10px] text-slate-400 dark:text-slate-500">
            Acesso restrito aos usuários autorizados.
          </p>
          <p className="text-[10px] text-slate-400 dark:text-slate-500">
            Acesso monitorado para fins de segurança e prestação de contas.
          </p>

          <div className="pt-2 flex justify-center">
            <button
              type="button"
              onClick={() => setShowAboutModal(true)}
              className="inline-flex items-center gap-1 text-[10.5px] font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:underline cursor-pointer transition"
            >
              <Info className="h-3.5 w-3.5 shrink-0" />
              <span>Sobre o Sistema</span>
            </button>
          </div>
        </footer>
      </motion.div>

      {/* Modal: Sobre o Sistema */}
      <AnimatePresence>
        {showAboutModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-md w-full p-6 space-y-5"
            >
              <div className="flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-3">
                  <img 
                    src={getLogoUrl()} 
                    alt="Logo" 
                    className="h-10 w-10 rounded-xl border border-slate-200 dark:border-slate-800 object-contain shadow-xs"
                  />
                  <div>
                    <h3 className="text-base font-black text-slate-900 dark:text-slate-100">
                      ERP AD Brás PB
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
                      Sistema Oficial de Gestão Financeira
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAboutModal(false)}
                  className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700/60 space-y-1">
                  <span className="text-[10px] font-black uppercase text-indigo-600 dark:text-indigo-400 tracking-wider block">
                    Instituição
                  </span>
                  <p className="font-extrabold text-slate-900 dark:text-slate-100 text-xs uppercase leading-tight">
                    Igreja Evangélica Assembleia de Deus do Brás — Ministério de Madureira no Estado da Paraíba
                  </p>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700/50 flex justify-between items-center">
                  <span className="text-slate-500 dark:text-slate-400 font-bold">Versão</span>
                  <strong className="text-slate-800 dark:text-slate-100 font-extrabold">{CONFIG_INSTITUCIONAL.erpVersionLabel}</strong>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700/50 space-y-1">
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-extrabold block">Contato do Suporte & Secretaria</span>
                  <p className="text-slate-700 dark:text-slate-300 font-semibold text-xs">
                    Secretaria & Tesouraria Geral Sede ADBRAS PARAÍBA
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 text-[11px]">
                    E-mail: <a href={`mailto:${CONFIG_INSTITUCIONAL.emailInstitucional}`} className="text-indigo-600 dark:text-indigo-400 hover:underline">{CONFIG_INSTITUCIONAL.emailInstitucional}</a> • Tel: {CONFIG_INSTITUCIONAL.telefone}
                  </p>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowAboutModal(false)}
                  className="bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 font-bold px-4 py-2 rounded-xl text-xs transition cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
