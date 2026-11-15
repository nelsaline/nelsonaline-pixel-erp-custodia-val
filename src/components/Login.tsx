import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ShieldCheck,
  Lock,
  Mail,
  User,
  Check,
  Loader2,
  AlertCircle,
  Key,
  Info,
  X,
  Eye,
  EyeOff,
} from 'lucide-react';
import { listFiliais, listUsers } from '../mockData';
import { databaseService } from '../lib/databaseService';
import { User as UserType, Filial } from '../types';
import { isProductionEnvironment } from '../lib/environment';
import { sanitizeLocalUsersStorage } from '../utils/sanitizeLocalUsers';
import { CONFIG_INSTITUCIONAL, getLogoUrl } from '../config/institucional';
import { syncService, SyncStatus } from '../services/SyncService';

interface LoginProps {
  onLoginSuccess: (user: UserType, filial: Filial) => void;
  onShowRecovery?: () => void;
  portalMode?: 'admin' | 'filial' | 'producao';
  onPortalModeChange?: (mode: 'admin' | 'filial' | 'producao') => void;
}

export default function Login({
  onLoginSuccess,
  onShowRecovery,
  portalMode = 'admin',
  onPortalModeChange,
}: LoginProps) {
  const [mode, setMode] = useState<'signin' | 'invite' | 'twofactor' | 'forgot'>('signin');
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => syncService.getStatus());
  const [showAboutModal, setShowAboutModal] = useState<boolean>(false);
  const [showPresets, setShowPresets] = useState<boolean>(false);
  const [directoryUsers, setDirectoryUsers] = useState<UserType[]>(listUsers);

  useEffect(() => {
    sanitizeLocalUsersStorage();
    databaseService.getUsers().then(setDirectoryUsers).catch(() => {});
    const unsubscribe = syncService.subscribe((status) => {
      setSyncStatus(status);
    });
    return () => unsubscribe();
  }, [portalMode]);

  const isOffline = syncStatus.state === 'OFFLINE_REAL' || syncStatus.state === 'CONTINGENCY_TEST';
  const isProductionEnv = isProductionEnvironment() || Boolean((import.meta as any).env?.PROD);

  const isSedeAdminUser = (role: string, filialId: string) => {
    return (
      role === 'ADMIN' ||
      role === 'ADMIN_GERAL' ||
      role === 'ADMIN_TI' ||
      role === 'PASTOR' ||
      ((role === 'TESOUREIRO' || role === 'SEGUNDO_TESOUREIRO') && filialId === 'SEDE')
    );
  };

  const syncPortalModeForUser = (user: { role: string; filialId: string }) => {
    if (portalMode === 'filial' && isSedeAdminUser(user.role, user.filialId)) {
      if (onPortalModeChange) onPortalModeChange('admin');
    } else if (portalMode === 'admin' && !isSedeAdminUser(user.role, user.filialId)) {
      if (onPortalModeChange) onPortalModeChange('filial');
    }
  };

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState('');

  const [inviteToken, setInviteToken] = useState('');
  const [verifiedInvite, setVerifiedInvite] = useState<{
    email: string;
    role: string;
    filialId: string;
  } | null>(null);

  const [tempToken2fa, setTempToken2fa] = useState('');
  const [code2fa, setCode2fa] = useState('');
  const [simulatedCode, setSimulatedCode] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const completeSession = (user: UserType) => {
    syncPortalModeForUser(user);
    const matchedFilial = listFiliais.find((f) => f.id === user.filialId) || listFiliais[0];
    onLoginSuccess(user, matchedFilial);
  };

  // Acesso Sandbox (exclusivo HML/DEV — autenticado via databaseService.authenticateSandboxUser)
  const handleSandboxSelect = async (preset: UserType) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (isProductionEnv) {
      setErrorMsg('Acesso de teste desabilitado em produção.');
      return;
    }
    setLoading(true);
    try {
      const authenticated = await databaseService.authenticateSandboxUser(preset.email);
      completeSession(authenticated);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Falha ao autenticar perfil de homologação.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setErrorMsg('Por favor, preencha todos os campos.');
      setLoading(false);
      return;
    }

    try {
      const result = await databaseService.authenticateUser(cleanEmail, password);
      if (result.status === '2fa_required') {
        setTempToken2fa(result.tempToken);
        setSimulatedCode(result.simulatedCode || '');
        setCode2fa('');
        setMode('twofactor');
        setSuccessMsg('Código de Verificação em Duas Etapas (2FA) disparado.');
      } else {
        completeSession(result.user);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'E-mail ou senha incorretos.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!code2fa || !tempToken2fa) {
      setErrorMsg('Informe o código de 6 dígitos.');
      setLoading(false);
      return;
    }

    try {
      const user = await databaseService.verify2faCode(tempToken2fa, code2fa);
      completeSession(user);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Código 2FA inválido ou expirado.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyInvitation = async (e: React.MouseEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    if (isOffline) {
      setErrorMsg(
        'A verificação de convites e novas homologações estão temporariamente suspensas no Modo de Contingência Local por motivos de alta segurança.'
      );
      setLoading(false);
      return;
    }

    if (!inviteToken || !email) {
      setErrorMsg('Preencha seu E-mail e o Token de Convite para validação.');
      setLoading(false);
      return;
    }

    try {
      const verified = await databaseService.verifyInvitation(
        inviteToken.trim(),
        email.trim().toLowerCase()
      );
      setVerifiedInvite({
        email: verified.email,
        role: verified.role,
        filialId: verified.filialId,
      });
      setSuccessMsg(
        'Convite institucional verificado com sucesso. Informe seu Nome Completo e defina uma Senha Forte.'
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Convite institucional não encontrado ou inválido.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    if (isOffline) {
      setErrorMsg(
        'O registro de novas contas está temporariamente suspenso no Modo de Contingência Local por motivos de alta segurança.'
      );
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
      await databaseService.acceptInvitation({
        token: inviteToken.trim(),
        email: email.trim().toLowerCase(),
        name: name.trim(),
        password,
      });

      setSuccessMsg(
        'Cadastro realizado com sucesso! Sua conta foi criada no estado PENDENTE e será ativada após homologação formal da Sede.'
      );
      setMode('signin');
      setPassword('');
      setName('');
      setInviteToken('');
      setVerifiedInvite(null);
      databaseService.getUsers().then(setDirectoryUsers).catch(() => {});
    } catch (err: any) {
      setErrorMsg(err?.message || 'Falha ao concluir cadastro de convite.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-4 relative"
      id="login-screen-root"
    >
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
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
            <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-slate-100 font-sans">
              ERP <span className={portalMode === 'filial' ? 'text-emerald-600' : 'text-blue-600'}>AD Brás PB</span>
            </h1>

            <p className="text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
              Sistema Oficial de Gestão Financeira
            </p>

            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-snug pt-1 flex flex-col items-center">
              <span className="whitespace-nowrap">Igreja Evangélica Assembleia de Deus do Brás</span>
              <span className="whitespace-nowrap">Ministério de Madureira no Estado da Paraíba</span>
            </div>
          </div>
        </div>

        {/* Portal Switcher Tabs */}
        <div
          className="flex items-center justify-center p-1 bg-slate-100 dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700/60 w-full text-xs font-bold"
          id="portal-switcher-tabs"
        >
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
          <div
            className="p-3.5 bg-red-500/10 border border-red-500/20 text-red-700 dark:text-red-400 text-xs rounded-2xl flex items-start gap-2.5"
            id="login-error-alert"
          >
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
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                E-mail
              </label>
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
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                Senha
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 dark:text-slate-500">
                  <Lock className="h-4 w-4" />
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Digite sua senha"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-10 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition text-slate-800 dark:text-slate-100"
                  id="auth-password-input"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold py-3 px-4 rounded-xl text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer uppercase tracking-wider disabled:opacity-60"
              id="auth-submit-button"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'ENTRAR NO SISTEMA'}
            </button>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => {
                  setMode('invite');
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                Registrar com convite
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onShowRecovery) {
                    onShowRecovery();
                  } else {
                    setMode('forgot');
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }
                }}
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
                  Código Sandbox HML
                </p>
                <p className="text-lg font-black tracking-widest font-mono mt-1 text-slate-900 dark:text-white">
                  {simulatedCode}
                </p>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block">
                Código OTP (6 dígitos)
              </label>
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
                onClick={() => {
                  setMode('signin');
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:underline cursor-pointer"
              >
                Voltar para o Login
              </button>
            </div>
          </form>
        )}

        {/* 3. INVITE REGISTRATION MODE */}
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
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block">
                    E-mail de Destino
                  </label>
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
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block">
                    Token de Convite Sede
                  </label>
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
                  <span className="text-[10px] uppercase font-black text-indigo-600 dark:text-indigo-400 tracking-wider">
                    Perfil Autorizado pela Sede
                  </span>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-slate-400 block">Cargo Autorizado:</span>
                      <strong className="text-slate-800 dark:text-slate-200 uppercase font-mono">
                        {verifiedInvite.role}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Filial Destinada:</span>
                      <strong className="text-slate-800 dark:text-slate-200 uppercase font-mono">
                        {verifiedInvite.filialId}
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block">
                    Seu Nome Completo
                  </label>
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
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block">
                    Definir Senha de Acesso
                  </label>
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
                onClick={() => {
                  setMode('signin');
                  setVerifiedInvite(null);
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:underline cursor-pointer"
              >
                Voltar para o Login
              </button>
            </div>
          </div>
        )}

        {/* 4. RECOVERY PASSWORD MODE */}
        {mode === 'forgot' && (
          <form onSubmit={(e) => e.preventDefault()} className="space-y-4">
            <div className="p-4 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-xs space-y-3 leading-relaxed">
              <p className="font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 text-sm">
                <span>🔒</span> Recuperação Segura de Senha
              </p>
              <p className="text-slate-700 dark:text-slate-300">
                Para proteger os dados financeiros da igreja, a recuperação de senha é realizada pela administração da Sede.
              </p>
              <div className="space-y-1 text-slate-700 dark:text-slate-300">
                <p className="font-semibold text-slate-800 dark:text-slate-200">
                  Se você não consegue acessar sua conta:
                </p>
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
                onClick={() => {
                  setMode('signin');
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:underline cursor-pointer"
              >
                Voltar para o Login
              </button>
            </div>
          </form>
        )}

        {/* Sandbox Profiles (Strictly Disabled in PROD; goes through databaseService.authenticateSandboxUser) */}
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
                    <span>🧪 Acesso Sandbox / Homologação</span>
                    <span className="text-[9px] px-1.5 py-0.2 rounded font-extrabold bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300">
                      {portalMode === 'admin' ? 'PORTAL SEDE' : 'PORTAL CONGREGAÇÃO'}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPresets(false)}
                    className="text-[10px] text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    Ocultar
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {directoryUsers
                    .filter((presetUser) => {
                      if (portalMode === 'filial') {
                        return (
                          presetUser.role === 'DIRIGENTE_LOCAL' ||
                          ((presetUser.role === 'TESOUREIRO' || presetUser.role === 'SEGUNDO_TESOUREIRO') &&
                            presetUser.filialId !== 'SEDE')
                        );
                      }
                      return (
                        presetUser.role === 'ADMIN' ||
                        presetUser.role === 'PASTOR' ||
                        ((presetUser.role === 'TESOUREIRO' || presetUser.role === 'SEGUNDO_TESOUREIRO') &&
                          presetUser.filialId === 'SEDE')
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
                          type="button"
                          disabled={loading}
                          onClick={() => handleSandboxSelect(presetUser)}
                          className="p-2 bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700/80 rounded-xl border border-slate-200 dark:border-slate-700/60 transition text-[10.5px] flex flex-col justify-between text-left cursor-pointer group"
                          id={`preset-login-${presetUser.id}`}
                        >
                          <div className="flex items-center justify-between w-full gap-1">
                            <span className="font-extrabold text-slate-800 dark:text-slate-100 truncate group-hover:text-emerald-600 transition">
                              {presetUser.name}
                            </span>
                            <span className="text-[7.5px] font-black px-1.5 py-0.5 rounded-md uppercase shrink-0 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                              {getRoleBadge(presetUser)}
                            </span>
                          </div>
                          <span className="text-[9.5px] text-slate-400 truncate w-full mt-0.5">
                            {presetUser.email}
                          </span>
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
          <p className="font-bold text-slate-700 dark:text-slate-300">ERP AD Brás PB © 2026</p>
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
                  <strong className="text-slate-800 dark:text-slate-100 font-extrabold">
                    {CONFIG_INSTITUCIONAL.erpVersionLabel}
                  </strong>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700/50 space-y-1">
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-extrabold block">
                    Contato do Suporte & Secretaria
                  </span>
                  <p className="text-slate-700 dark:text-slate-300 font-semibold text-xs">
                    Secretaria & Tesouraria Geral Sede ADBRAS PARAÍBA
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 text-[11px]">
                    E-mail:{' '}
                    <a
                      href={`mailto:${CONFIG_INSTITUCIONAL.emailInstitucional}`}
                      className="text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      {CONFIG_INSTITUCIONAL.emailInstitucional}
                    </a>{' '}
                    • Tel: {CONFIG_INSTITUCIONAL.telefone}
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
