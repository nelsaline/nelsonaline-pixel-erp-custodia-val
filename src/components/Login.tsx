import React, { useState, useEffect } from 'react';
import { User, Filial } from '../types';
import { listUsers, listFiliais } from '../mockData';
import { databaseService } from '../lib/databaseService';
import { Mail, Lock, Eye, EyeOff, Info, CheckCircle2, UserCheck, X, ShieldCheck } from 'lucide-react';

interface LoginProps {
  onLoginSuccess: (user: User, filial: Filial) => void;
  onShowRecovery: () => void;
  portalMode: 'admin' | 'filial' | 'producao';
  onPortalModeChange: (mode: 'admin' | 'filial' | 'producao') => void;
}

export default function Login({
  onLoginSuccess,
  onShowRecovery,
  onPortalModeChange
}: LoginProps) {
  const [scope, setScope] = useState<'SEDE' | 'CONGREGACAO'>('SEDE');
  const [selectedFilialId, setSelectedFilialId] = useState<string>('FILIAL_10');
  const [email, setEmail] = useState<string>('nelson.aline@gmail.com');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [showSobre, setShowSobre] = useState<boolean>(false);

  // Estado 2FA
  const [pending2faToken, setPending2faToken] = useState<string | null>(null);
  const [twoFaCode, setTwoFaCode] = useState<string>('');
  const [twoFaHint, setTwoFaHint] = useState<string | null>(null);

  // Estado Modal Convite Real
  const [showConviteModal, setShowConviteModal] = useState<boolean>(false);
  const [conviteToken, setConviteToken] = useState<string>('');
  const [conviteEmail, setConviteEmail] = useState<string>('');
  const [conviteNome, setConviteNome] = useState<string>('');
  const [conviteSenha, setConviteSenha] = useState<string>('');
  const [conviteVerificado, setConviteVerificado] = useState<{
    role: string;
    filialId: string;
    email: string;
  } | null>(null);
  const [conviteMsg, setConviteMsg] = useState<{ tipo: 'ok' | 'err'; texto: string } | null>(null);

  // Seletor auxiliar de perfis (preenche apenas e-mail — exige senha válida)
  const [showQuickAccess, setShowQuickAccess] = useState<boolean>(false);
  const [directoryUsers, setDirectoryUsers] = useState<User[]>(listUsers);

  useEffect(() => {
    databaseService.getUsers().then(setDirectoryUsers).catch(() => {});
  }, []);

  const handleScopeChange = (newScope: 'SEDE' | 'CONGREGACAO') => {
    setScope(newScope);
    setError('');
    setPending2faToken(null);
    if (newScope === 'SEDE') {
      setEmail('nelson.aline@gmail.com');
      onPortalModeChange('admin');
    } else {
      setEmail('alineroberta1975@gmail.com');
      onPortalModeChange('filial');
    }
  };

  const completeSession = (user: User) => {
    const filial = listFiliais.find(f => f.id === user.filialId) || listFiliais[0];
    onLoginSuccess(user, filial);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      const result = await databaseService.authenticateUser(email, password);
      if (result.status === '2fa_required') {
        setPending2faToken(result.tempToken);
        setTwoFaHint(result.simulatedCode || null);
        setTwoFaCode('');
      } else {
        completeSession(result.user);
      }
    } catch (err: any) {
      setError(err?.message || 'Falha na autenticação. Verifique seu e-mail e senha.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerify2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pending2faToken) return;
    setError('');
    setIsLoading(true);
    try {
      const user = await databaseService.verify2faCode(pending2faToken, twoFaCode);
      completeSession(user);
    } catch (err: any) {
      setError(err?.message || 'Código 2FA inválido ou expirado.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectProfileEmail = async (u: User) => {
    if ((import.meta as any).env.PROD) {
      setError('Acesso negado em produção: seletores rápidos desativados.');
      return;
    }
    setError('');
    setIsLoading(true);
    try {
      const user = await databaseService.authenticateSandboxUser(u.email);
      completeSession(user);
    } catch (err: any) {
      setError(err?.message || 'Falha ao autenticar perfil sandbox.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleValidarConvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setConviteMsg(null);
    try {
      if (!conviteVerificado) {
        const verified = await databaseService.verifyInvitation(conviteToken, conviteEmail || undefined);
        setConviteVerificado({
          role: verified.role,
          filialId: verified.filialId,
          email: verified.email
        });
        setConviteEmail(verified.email);
        setConviteMsg({
          tipo: 'ok',
          texto: `Convite validado para ${verified.email} (${verified.role} • ${verified.filialId}). Complete seu nome e senha forte para registrar.`
        });
      } else {
        await databaseService.acceptInvitation({
          token: conviteToken,
          email: conviteEmail,
          name: conviteNome,
          password: conviteSenha
        });
        setConviteMsg({
          tipo: 'ok',
          texto: 'Cadastro concluído com sucesso! Sua conta foi registrada em estado PENDENTE e será liberada após ativação pela Sede.'
        });
        setConviteVerificado(null);
        setConviteToken('');
        setConviteNome('');
        setConviteSenha('');
        const refreshed = await databaseService.getUsers();
        setDirectoryUsers(refreshed);
      }
    } catch (err: any) {
      setConviteMsg({
        tipo: 'err',
        texto: err?.message || 'Convite inválido, expirado ou dados inconsistentes.'
      });
    }
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] dark:bg-slate-950 flex flex-col justify-center items-center p-4 sm:p-6 lg:p-8 antialiased">
      <div className="w-full max-w-[558px] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-8 sm:p-11 shadow-xl space-y-6">
        <div className="flex justify-center">
          <img
            src="/logo_adbras.png"
            alt="AD Brás Paraíba Sede"
            className="w-[106px] h-[106px] rounded-2xl shadow-md object-cover border border-amber-500/20"
          />
        </div>

        <div className="text-center space-y-1">
          <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            ERP <span className="text-blue-600">AD Brás PB</span>
          </h1>
          <p className="text-[11px] font-black tracking-wider text-slate-800 dark:text-slate-200 uppercase">
            SISTEMA OFICIAL DE GESTÃO FINANCEIRA
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium leading-relaxed mt-1">
            Igreja Evangélica Assembleia de Deus do Brás<br />
            Ministério de Madureira no Estado da Paraíba
          </p>
        </div>

        {/* Segmented Control [ SEDE | CONGREGAÇÃO ] */}
        <div className="bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl flex items-center justify-between gap-1">
          <button
            type="button"
            onClick={() => handleScopeChange('SEDE')}
            className={`flex-1 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider transition cursor-pointer ${
              scope === 'SEDE'
                ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
            }`}
          >
            SEDE
          </button>
          <button
            type="button"
            onClick={() => handleScopeChange('CONGREGACAO')}
            className={`flex-1 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider transition cursor-pointer ${
              scope === 'CONGREGACAO'
                ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
            }`}
          >
            CONGREGAÇÃO
          </button>
        </div>

        {scope === 'CONGREGACAO' && (
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-850 border border-slate-200/60 dark:border-slate-800 text-xs">
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
              Congregação Local
            </label>
            <select
              value={selectedFilialId}
              onChange={(e) => {
                setSelectedFilialId(e.target.value);
                if (e.target.value === 'FILIAL_10') {
                  setEmail('alineroberta1975@gmail.com');
                }
              }}
              className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs font-bold text-slate-800 dark:text-white focus:outline-none"
            >
              <option value="FILIAL_10">AD Brás — Nova República ⭐ (Unidade Piloto)</option>
              <option value="FILIAL_01">AD Brás — Cabedelo</option>
              <option value="FILIAL_02">AD Brás — Bayeux</option>
            </select>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-300 text-xs font-semibold text-center">
            {error}
          </div>
        )}

        {pending2faToken ? (
          <form onSubmit={handleVerify2fa} className="space-y-4">
            <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs text-blue-800 dark:text-blue-200 space-y-1">
              <strong className="flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4" /> Verificação em Dois Fatores (2FA)
              </strong>
              <p className="text-[11px]">
                Informe o código de 6 dígitos emitido pelo servidor para concluir o acesso administrativo.
              </p>
              {twoFaHint && (
                <p className="text-[11px] font-mono font-bold">
                  Código Sandbox HML: {twoFaHint}
                </p>
              )}
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5 text-left">
                Código 2FA (6 dígitos)
              </label>
              <input
                type="text"
                required
                maxLength={6}
                value={twoFaCode}
                onChange={(e) => setTwoFaCode(e.target.value)}
                placeholder="000000"
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-sm font-mono font-black tracking-widest text-center text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setPending2faToken(null);
                  setTwoFaCode('');
                }}
                className="flex-1 py-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
              >
                Voltar
              </button>
              <button
                type="submit"
                disabled={isLoading}
                className="flex-1 py-3 rounded-xl bg-[#009966] hover:bg-[#008855] text-white font-black text-xs uppercase cursor-pointer"
              >
                Validar 2FA
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5 text-left">
                E-mail
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="Digite seu e-mail"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white dark:focus:bg-slate-800 transition"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5 text-left">
                Senha
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  placeholder="Digite sua senha"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-10 pr-10 py-3 text-xs text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white dark:focus:bg-slate-800 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-4 rounded-xl bg-[#009966] hover:bg-[#008855] disabled:opacity-60 text-white font-black text-sm uppercase tracking-wider transition shadow-md shadow-[#009966]/25 cursor-pointer"
            >
              {isLoading ? 'AUTENTICANDO...' : 'ENTRAR NO SISTEMA'}
            </button>
          </form>
        )}

        <div className="flex items-center justify-between text-xs pt-1">
          <button
            type="button"
            onClick={() => {
              setConviteMsg(null);
              setConviteVerificado(null);
              setShowConviteModal(true);
            }}
            className="font-bold text-blue-600 hover:underline cursor-pointer"
          >
            Registrar com convite
          </button>
          <button
            type="button"
            onClick={onShowRecovery}
            className="text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:underline cursor-pointer"
          >
            Esqueceu sua senha?
          </button>
        </div>

        <div className="border-t border-slate-100 dark:border-slate-800 pt-5 space-y-1 text-center">
          <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
            ERP AD Brás PB © 2026
          </p>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">
            Acesso restrito aos usuários autorizados.
          </p>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">
            Acesso monitorado para fins de segurança e prestação de contas.
          </p>
          <button
            type="button"
            onClick={() => setShowSobre(true)}
            className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center justify-center gap-1 mx-auto mt-2 cursor-pointer"
          >
            <Info className="h-3.5 w-3.5" /> Sobre o Sistema
          </button>
        </div>
      </div>

      {!(import.meta as any).env.PROD && (
        <div className="max-w-[460px] w-full mt-4 text-center">
          <button
            type="button"
            onClick={() => setShowQuickAccess(!showQuickAccess)}
            className="text-[11px] font-bold text-slate-500 hover:text-blue-600 transition flex items-center justify-center gap-1 mx-auto cursor-pointer"
          >
            <UserCheck className="h-3.5 w-3.5" />
            {showQuickAccess ? 'Ocultar Diretório de Perfis' : 'Selecionar E-mail de Perfil Homologado'}
          </button>

          {showQuickAccess && (
            <div className="mt-3 p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm grid grid-cols-2 gap-2 text-left">
              {directoryUsers.map(u => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => handleSelectProfileEmail(u)}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition cursor-pointer text-left"
                >
                  <div className="font-extrabold text-[11px] text-slate-900 dark:text-white truncate">
                    {u.name.split(' - ')[0]}
                  </div>
                  <div className="text-[9px] text-blue-600 dark:text-blue-400 font-bold uppercase mt-0.5">
                    {u.role} • {u.filialId}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal Sobre o Sistema */}
      {showSobre && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4 text-left">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <img src="/logo_adbras.png" alt="AD Brás" className="w-8 h-8 rounded-lg" />
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Sobre o ERP AD Brás PB</h3>
              </div>
              <button onClick={() => setShowSobre(false)} className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-2">
              <p><strong>Versão:</strong> v1.4.5 SSOT Canônica (Novembro/2026)</p>
              <p><strong>Entidade:</strong> Igreja Evangélica Assembleia de Deus do Brás — Ministério de Madureira no Estado da Paraíba.</p>
              <p><strong>Finalidade:</strong> Prestação mensal de contas das congregações, controle canônico de custódia (caixa físico e bancário), conciliação e apuração regimental do repasse de 30% à Sede.</p>
              <p><strong>Unidade Piloto:</strong> AD Brás — Nova República — João Pessoa (FILIAL_10).</p>
            </div>
            <button
              onClick={() => setShowSobre(false)}
              className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-xs cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {/* Modal Registrar com Convite (Fluxo Real sem window.alert) */}
      {showConviteModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleValidarConvite}
            className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4 text-left"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Registrar com Convite Oficial</h3>
              <button
                type="button"
                onClick={() => setShowConviteModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {conviteMsg && (
              <div
                className={`p-3 rounded-xl text-xs font-bold ${
                  conviteMsg.tipo === 'ok'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                    : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                }`}
              >
                {conviteMsg.texto}
              </div>
            )}

            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                Token do Convite *
              </label>
              <input
                type="text"
                required
                placeholder="Ex: ADBRAS-XXXX-YYYY"
                value={conviteToken}
                onChange={(e) => setConviteToken(e.target.value)}
                disabled={Boolean(conviteVerificado)}
                className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold uppercase text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                E-mail Autorizado *
              </label>
              <input
                type="email"
                required
                placeholder="E-mail vinculado ao convite"
                value={conviteEmail}
                onChange={(e) => setConviteEmail(e.target.value)}
                disabled={Boolean(conviteVerificado)}
                className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
              />
            </div>

            {conviteVerificado && (
              <>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                    Nome Completo *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Seu nome completo"
                    value={conviteNome}
                    onChange={(e) => setConviteNome(e.target.value)}
                    className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                    Definir Senha Forte (mín. 8 chars, 1 maiúscula, 1 número) *
                  </label>
                  <input
                    type="password"
                    required
                    placeholder="Defina sua senha de acesso"
                    value={conviteSenha}
                    onChange={(e) => setConviteSenha(e.target.value)}
                    className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </>
            )}

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowConviteModal(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer flex items-center justify-center gap-1"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {conviteVerificado ? 'Concluir Cadastro' : 'Validar Convite'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
