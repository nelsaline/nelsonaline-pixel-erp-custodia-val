import React, { useState, useEffect } from 'react';
import { User, UserRole, ConviteInstitucional, Filial } from '../types';
import { databaseService } from '../lib/databaseService';
import { can, Permission } from '../lib/permissions';
import { Shield, UserPlus, CheckCircle2, AlertTriangle, Lock, Power, Mail, Copy, Check } from 'lucide-react';

interface UsuariosManagerProps {
  currentUser: User;
}

export default function UsuariosManager({ currentUser }: UsuariosManagerProps) {
  const [users, setUsers] = useState<User[]>([]);
  const [invitations, setInvitations] = useState<ConviteInstitucional[]>([]);
  const [filiais, setFiliais] = useState<Filial[]>([]);
  const [novoEmail, setNovoEmail] = useState('');
  const [novoRole, setNovoRole] = useState<UserRole>('TESOUREIRO');
  const [novaFilial, setNovaFilial] = useState(
    currentUser.role === 'PASTOR' ? currentUser.filialId : 'FILIAL_01'
  );
  const [feedback, setFeedback] = useState<{ tipo: 'ok' | 'err'; texto: string } | null>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  const autorizado = can(currentUser, Permission.SETTINGS_USERS);

  const carregarDados = async () => {
    const [uList, iList, fList] = await Promise.all([
      databaseService.getUsers(),
      databaseService.getInvitations(),
      databaseService.getIgrejas()
    ]);
    setUsers(uList);
    setInvitations(iList);
    setFiliais(fList);
  };

  useEffect(() => {
    if (autorizado) {
      carregarDados();
    }
  }, [autorizado]);

  if (!autorizado) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 border border-rose-200 dark:border-rose-900 text-center space-y-2">
        <Lock className="h-8 w-8 text-rose-500 mx-auto" />
        <h2 className="text-base font-black text-slate-900 dark:text-white">Acesso Negado (RBAC)</h2>
        <p className="text-xs text-slate-500">
          Seu perfil ({currentUser.role}) não possui permissão para gerir usuários ou emitir convites institucionais.
        </p>
      </div>
    );
  }

  const handleConvidar = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const invite = await databaseService.createInvitation({
        inviteeEmail: novoEmail,
        role: novoRole,
        filialId: currentUser.role === 'PASTOR' ? currentUser.filialId : novaFilial,
        requester: currentUser
      });
      setNovoEmail('');
      await carregarDados();
      setFeedback({
        tipo: 'ok',
        texto: `Convite emitido com sucesso para ${invite.email}! Token: ${invite.token} (validade 24h)`
      });
    } catch (err: any) {
      setFeedback({
        tipo: 'err',
        texto: err?.message || 'Erro ao emitir convite institucional.'
      });
    }
  };

  const handleToggleActive = async (target: User) => {
    setFeedback(null);
    try {
      const nextAtivo = target.ativo === false;
      await databaseService.toggleUserActive(target.id, nextAtivo, currentUser);
      await carregarDados();
      setFeedback({
        tipo: 'ok',
        texto: `Conta ${target.email} atualizada para ${nextAtivo ? 'ATIVA' : 'INATIVA'}.`
      });
    } catch (err: any) {
      setFeedback({
        tipo: 'err',
        texto: err?.message || 'Operação não permitida para este usuário.'
      });
    }
  };

  const handleCopyToken = (token: string) => {
    navigator.clipboard.writeText(token);
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(null), 3000);
  };

  const getFilialName = (id: string) => {
    const f = filiais.find(item => item.id === id);
    return f ? f.name : id;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Shield className="h-6 w-6 text-blue-600" />
            Gestão de Usuários & Convites Canônicos
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Perfis homologados com persistência SSOT local, incluindo 2º Tesoureiro (Substituto Autorizado)
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center gap-2 ${
            feedback.tipo === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-500/30 text-rose-700 dark:text-rose-300'
          }`}
        >
          {feedback.tipo === 'ok' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertTriangle className="h-4 w-4 shrink-0" />}
          <span>{feedback.texto}</span>
        </div>
      )}

      {/* Formulário de Convite */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
          <UserPlus className="h-4 w-4 text-blue-500" /> Emitir Novo Convite Institucional
        </h3>

        <form onSubmit={handleConvidar} className="grid grid-cols-1 sm:grid-cols-5 gap-3">
          <div className="sm:col-span-2">
            <input
              type="email"
              placeholder="E-mail institucional"
              value={novoEmail}
              onChange={(e) => setNovoEmail(e.target.value)}
              required
              className="w-full text-xs p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <select
              value={novoRole}
              onChange={(e) => setNovoRole(e.target.value as UserRole)}
              className="w-full text-xs font-bold p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option value="TESOUREIRO">TESOUREIRO</option>
              <option value="SEGUNDO_TESOUREIRO">SEGUNDO_TESOUREIRO</option>
              <option value="DIRIGENTE_LOCAL">DIRIGENTE_LOCAL</option>
              <option value="PASTOR">PASTOR</option>
              {currentUser.role === 'ADMIN' && <option value="ADMIN">ADMIN (TI)</option>}
            </select>
          </div>
          <div>
            <select
              value={currentUser.role === 'PASTOR' ? currentUser.filialId : novaFilial}
              onChange={(e) => setNovaFilial(e.target.value)}
              disabled={currentUser.role === 'PASTOR'}
              className="w-full text-xs font-bold p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              {filiais.map(f => (
                <option key={f.id} value={f.id}>{f.id} - {f.name}</option>
              ))}
            </select>
          </div>
          <div>
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition cursor-pointer shadow-md shadow-blue-500/20"
            >
              Emitir Convite
            </button>
          </div>
        </form>
      </div>

      {/* Lista de Usuários Persistidos */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
          Contas Registradas no Sistema ({users.length})
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {users.map(u => {
            const ativo = u.ativo !== false;
            return (
              <div
                key={u.id}
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-850 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">{u.name}</h4>
                  <span className="text-[11px] text-slate-500 font-medium block truncate mt-0.5">{u.email}</span>
                  <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 mt-1.5 block uppercase">
                    {u.role} • Unidade: {getFilialName(u.filialId)}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                      ativo
                        ? 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60'
                        : 'text-rose-600 bg-rose-50 dark:bg-rose-950/60'
                    }`}
                  >
                    {ativo ? 'Ativo' : 'Inativo'}
                  </span>
                  {u.id !== currentUser.id && (
                    <button
                      type="button"
                      onClick={() => handleToggleActive(u)}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                      title={ativo ? 'Desativar Conta' : 'Homologar / Ativar Conta'}
                    >
                      <Power className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Convites Emitidos */}
      {invitations.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
            Convites Institucionais Emitidos ({invitations.length})
          </h3>
          <div className="space-y-2">
            {invitations.map(inv => (
              <div
                key={inv.id}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-850 border border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <strong className="text-slate-900 dark:text-white">{inv.email}</strong>
                  <span className="text-[11px] text-slate-500 ml-2">
                    {inv.role} • {getFilialName(inv.filialId)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <code className="text-[11px] font-mono bg-slate-200 dark:bg-slate-800 px-2 py-0.5 rounded">
                    {inv.token}
                  </code>
                  <button
                    onClick={() => handleCopyToken(inv.token)}
                    className="p-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-300 transition"
                    title="Copiar token"
                  >
                    {copiedToken === inv.token ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                    {inv.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
