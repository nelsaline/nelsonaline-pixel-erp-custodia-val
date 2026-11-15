import React, { useState, useEffect } from 'react';
import { 
  Coins, Wallet, Building2, Landmark, RefreshCw, ArrowRightLeft, 
  CheckCircle2, AlertTriangle, Calendar, Plus, Play, StopCircle, ArrowDownCircle, ShieldCheck,
  CheckSquare, FileText, Lock, Pencil, Printer, BookOpen, Search, Filter, X, BarChart3,
  PieChart, HelpCircle, Check, DollarSign
} from 'lucide-react';
import { User, Filial, AuditoriaLog } from '../types';
import { databaseService } from '../lib/databaseService';
import { SYSTEM_CONFIG } from '../config/institucional';
import { can, enforcePermission, Permission } from '../lib/permissions';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import SensitiveActionDialog from './security/SensitiveActionDialog';
import { securityService, SensitiveActionDetails } from '../services/SecurityService';
import { PrintService } from '../services/PrintService';
import { getFormattedRoleTitle, inferGenderByName } from '../utils/roleUtils';

interface Account {
  id: string;
  name: string;
  type: 'dinheiro' | 'banco' | 'pix';
  balance: number;
}

interface CashSession {
  id: string;
  data: string;
  abertoPor: string;
  fechadoPor?: string;
  valorAbertura: number;
  valorFechamento?: number;
  valorDivergencia?: number;
  status: 'Aberto' | 'Fechado' | 'Aguardando Ratificacao' | 'Ratificado' | 'Correcao Solicitada';
  abertoEm: string;
  fechadoEm?: string;
  observacoes?: string;
  ratificadoPor?: string;
  ratificadoEm?: string;
  parecerDirigente?: string;
  hashRatificacao?: string;
}

interface ControleCaixaFisicoProps {
  currentUser: User;
  currentFilial: Filial;
  addAuditLog: (actionDesc: string) => void;
}

const getDefaultAccounts = (filial: Filial): Account[] => {
  if (filial.isSede) {
    return [
      { id: 'caixa_igreja', name: 'Caixa Sede (Físico)', type: 'dinheiro', balance: 0.00 },
      { id: 'banco_santander', name: 'Banco Santander (Sede)', type: 'banco', balance: 0.00 },
      { id: 'banco_bb', name: 'Banco do Brasil (Sede)', type: 'banco', balance: 0.00 },
      { id: 'pix_ativo', name: 'PIX Institucional Sede', type: 'pix', balance: 0.00 },
      { id: 'dinheiro_cofre', name: 'Dinheiro (Cofre Sede)', type: 'dinheiro', balance: 0.00 }
    ];
  }
  return [
    { id: 'caixa_igreja', name: 'Caixa Local (Físico)', type: 'dinheiro', balance: 0.00 },
    { id: 'banco_filial', name: `Banco Santander - ${filial.name}`, type: 'banco', balance: 0.00 }
  ];
};

export default function ControleCaixaFisico({ currentUser, currentFilial, addAuditLog }: ControleCaixaFisicoProps) {
  const [accounts, setAccounts] = useState<Account[]>(() => {
    return getDefaultAccounts(currentFilial);
  });

  const [sessions, setSessions] = useState<CashSession[]>([]);

  const [showNormasModal, setShowNormasModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [showOpenModal, setShowOpenModal] = useState(false);
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [showSangriaModal, setShowSangriaModal] = useState(false);
  
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');

  const [selectedSessionToRatify, setSelectedSessionToRatify] = useState<CashSession | null>(null);
  const [parecerText, setParecerText] = useState('');

  const [openVal, setOpenVal] = useState('0.00');
  const [openObs, setOpenObs] = useState('');
  const [closeVal, setCloseVal] = useState('');
  const [closeObs, setCloseObs] = useState('');

  const [fromAcc, setFromAcc] = useState('');
  const [toAcc, setToAcc] = useState('');
  const [transferVal, setTransferVal] = useState('');
  const [transferObs, setTransferObs] = useState('');

  const [sangriaAcc, setSangriaAcc] = useState('caixa_igreja');
  const [sangriaVal, setSangriaVal] = useState('');
  const [sangriaObs, setSangriaObs] = useState('');

  const [sensitiveDialog, setSensitiveDialog] = useState<{
    isOpen: boolean;
    permission: Permission;
    title: string;
    description?: string;
    actionDetails: SensitiveActionDetails;
    onConfirm: (reason?: string) => Promise<void> | void;
  }>({
    isOpen: false,
    permission: Permission.BANK_MANAGE,
    title: '',
    actionDetails: { operacao: '' },
    onConfirm: () => {},
  });

  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [editAccName, setEditAccName] = useState('');
  const [editAccType, setEditAccType] = useState<'dinheiro' | 'banco' | 'pix'>('banco');

  const [isSessionOpen, setIsSessionOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ tipo: 'ok' | 'err'; texto: string } | null>(null);

  useEffect(() => {
    let active = true;
    const loadData = async () => {
      let accs = await databaseService.getContasFinanceiras(currentFilial.id);
      const sesss = await databaseService.getSessoesCaixa(currentFilial.id);
      if (active) {
        if (accs.length > 0) {
          setAccounts(accs);
        } else {
          const defaultAccs = getDefaultAccounts(currentFilial);
          setAccounts(defaultAccs);
          await databaseService.saveContasFinanceiras(currentFilial.id, defaultAccs, currentUser);
        }
        if (sesss.length > 0) {
          setSessions(sesss);
          setIsSessionOpen(sesss.some((s: CashSession) => s.status === 'Aberto'));
        }
      }
    };
    loadData();
    return () => {
      active = false;
    };
  }, [currentFilial.id]);

  useEffect(() => {
    if (accounts.length > 0) {
      if (!accounts.some(a => a.id === fromAcc)) {
        setFromAcc(accounts[0].id);
      }
      if (!accounts.some(a => a.id === toAcc)) {
        const otherAcc = accounts.find(a => a.id !== accounts[0].id);
        setToAcc(otherAcc ? otherAcc.id : accounts[0].id);
      }
    }
  }, [accounts]);

  const handleOpenEditAccount = (acc: Account) => {
    if (!can(currentUser, Permission.BANK_MANAGE, currentFilial.id)) {
      setFeedback({ tipo: 'err', texto: 'Acesso Negado: Seu perfil não possui permissão para alterar contas financeiras.' });
      return;
    }
    setEditingAccount(acc);
    setEditAccName(acc.name);
    setEditAccType(acc.type);
  };

  const handleSaveAccountEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAccount || !editAccName.trim()) return;

    const oldName = editingAccount.name;
    const newName = editAccName.trim();
    const oldType = editingAccount.type;
    const newType = editAccType;

    setSensitiveDialog({
      isOpen: true,
      permission: Permission.BANK_MANAGE,
      title: 'Alteração de Estrutura Bancária',
      description: `Alteração da conta "${oldName}" para "${newName}". Reautentique para confirmar.`,
      actionDetails: {
        operacao: `Alteração de Conta Bancária: ${oldName} -> ${newName}`,
        beforeData: { name: oldName, type: oldType },
        afterData: { name: newName, type: newType },
        congregracao: currentFilial.name,
      },
      onConfirm: async () => {
        const updatedAccs = accounts.map(a => 
          a.id === editingAccount.id ? { ...a, name: newName, type: newType } : a
        );
        setAccounts(updatedAccs);
        await databaseService.saveContasFinanceiras(currentFilial.id, updatedAccs, currentUser);
        setEditingAccount(null);
        setFeedback({ tipo: 'ok', texto: 'Conta bancária atualizada com sucesso.' });
      },
    });
  };

  const handleOpenSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (isSessionOpen) {
      setFeedback({ tipo: 'err', texto: 'Já existe um caixa aberto para esta unidade.' });
      return;
    }
    const val = Number(openVal);
    if (isNaN(val) || val < 0) {
      setFeedback({ tipo: 'err', texto: 'Insira um valor de abertura válido.' });
      return;
    }

    const newSess: CashSession = {
      id: `sess_${Date.now()}`,
      data: new Date().toISOString().split('T')[0],
      abertoPor: `${currentUser.name} (${currentFilial.isSede ? 'Sede' : currentFilial.name})`,
      valorAbertura: val,
      status: 'Aberto',
      abertoEm: new Date().toISOString(),
      observacoes: openObs
    };

    const nextSessions = [newSess, ...sessions];
    setSessions(nextSessions);
    await databaseService.saveSessoesCaixa(currentFilial.id, nextSessions);
    setIsSessionOpen(true);
    setShowOpenModal(false);
    setOpenObs('');
    addAuditLog(`Efetuou Abertura de Caixa Físico. Saldo inicial: R$ ${val.toFixed(2)}`);
    setFeedback({ tipo: 'ok', texto: 'Caixa aberto com sucesso!' });
  };

  const handleCloseSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const activeIdx = sessions.findIndex(s => s.status === 'Aberto');
    if (activeIdx === -1) {
      setFeedback({ tipo: 'err', texto: 'Nenhum caixa aberto encontrado.' });
      return;
    }

    const val = Number(closeVal);
    if (isNaN(val) || val < 0) {
      setFeedback({ tipo: 'err', texto: 'Insira um valor de fechamento válido.' });
      return;
    }

    const activeSession = sessions[activeIdx];
    const theoreticalBalance = accounts.find(a => a.id === 'caixa_igreja')?.balance || 0;
    const divergence = val - theoreticalBalance;

    const updatedSessions = [...sessions];
    const statusFinal: CashSession['status'] = currentUser.role === 'TESOUREIRO' ? 'Aguardando Ratificacao' : 'Fechado';
    
    updatedSessions[activeIdx] = {
      ...activeSession,
      status: statusFinal,
      fechadoPor: `${currentUser.name} (${currentFilial.isSede ? 'Sede' : currentFilial.name})`,
      fechadoEm: new Date().toISOString(),
      valorFechamento: val,
      valorDivergencia: divergence,
      observacoes: closeObs
    };

    const updatedAccounts = accounts.map(a => a.id === 'caixa_igreja' ? { ...a, balance: val } : a);
    setAccounts(updatedAccounts);
    setSessions(updatedSessions);
    setIsSessionOpen(false);

    await databaseService.saveContasFinanceiras(currentFilial.id, updatedAccounts, currentUser);
    await databaseService.saveSessoesCaixa(currentFilial.id, updatedSessions);

    setShowCloseModal(false);
    setCloseVal('');
    setCloseObs('');
    
    addAuditLog(`Fechamento de Caixa Físico. Contado: R$ ${val.toFixed(2)}. Divergência: R$ ${divergence.toFixed(2)}`);
    setFeedback({ tipo: 'ok', texto: `Caixa fechado com sucesso! Diferença: R$ ${divergence.toFixed(2)}` });
  };

  const handleRatification = async (session: CashSession, action: 'Ratificar' | 'Recusar') => {
    setFeedback(null);
    if (action === 'Recusar' && !parecerText.trim()) {
      setFeedback({ tipo: 'err', texto: 'Informe o motivo da devolução.' });
      return;
    }

    const updated = [...sessions];
    const idx = updated.findIndex(s => s.id === session.id);
    if (idx !== -1) {
      if (action === 'Ratificar') {
        const hash = 'CHANCE_DIG_' + Math.random().toString(36).substring(2, 10).toUpperCase();
        updated[idx] = {
          ...updated[idx],
          status: 'Ratificado',
          ratificadoPor: currentUser.name,
          ratificadoEm: new Date().toISOString(),
          parecerDirigente: parecerText,
          hashRatificacao: hash
        };
        addAuditLog(`Dirigente Local ${currentUser.name} ratificou o caixa de ${session.data}. Hash: ${hash}`);
        setFeedback({ tipo: 'ok', texto: `Caixa ratificado com sucesso! Hash: ${hash}` });
      } else {
        updated[idx] = {
          ...updated[idx],
          status: 'Correcao Solicitada',
          ratificadoPor: currentUser.name,
          ratificadoEm: new Date().toISOString(),
          parecerDirigente: parecerText
        };
        addAuditLog(`Dirigente Local ${currentUser.name} devolveu o caixa de ${session.data} para correção.`);
        setFeedback({ tipo: 'ok', texto: 'Caixa devolvido para correção.' });
      }
      setSessions(updated);
      await databaseService.saveSessoesCaixa(currentFilial.id, updated);
      setSelectedSessionToRatify(null);
      setParecerText('');
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const val = Number(transferVal);
    if (isNaN(val) || val <= 0) {
      setFeedback({ tipo: 'err', texto: 'Insira um valor válido para transferência.' });
      return;
    }
    if (fromAcc === toAcc) {
      setFeedback({ tipo: 'err', texto: 'A conta de origem e destino devem ser diferentes.' });
      return;
    }
    const sourceAccObj = accounts.find(a => a.id === fromAcc);
    if (!sourceAccObj || sourceAccObj.balance < val) {
      setFeedback({ tipo: 'err', texto: 'Saldo insuficiente na conta de origem.' });
      return;
    }

    const updatedAccounts = accounts.map(a => {
      if (a.id === fromAcc) return { ...a, balance: a.balance - val };
      if (a.id === toAcc) return { ...a, balance: a.balance + val };
      return a;
    });

    setAccounts(updatedAccounts);
    await databaseService.saveContasFinanceiras(currentFilial.id, updatedAccounts, currentUser);

    setShowTransferModal(false);
    setTransferVal('');
    setTransferObs('');
    addAuditLog(`Transferência interna: R$ ${val.toFixed(2)} de ${fromAcc} para ${toAcc}.`);
    setFeedback({ tipo: 'ok', texto: 'Transferência realizada com sucesso!' });
  };

  const handleSangria = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const val = Number(sangriaVal);
    if (isNaN(val) || val <= 0) {
      setFeedback({ tipo: 'err', texto: 'Insira um valor válido para sangria.' });
      return;
    }
    const sourceAccObj = accounts.find(a => a.id === sangriaAcc);
    if (!sourceAccObj || sourceAccObj.balance < val) {
      setFeedback({ tipo: 'err', texto: 'Saldo insuficiente na conta selecionada.' });
      return;
    }

    const updatedAccounts = accounts.map(a => a.id === sangriaAcc ? { ...a, balance: a.balance - val } : a);
    setAccounts(updatedAccounts);
    await databaseService.saveContasFinanceiras(currentFilial.id, updatedAccounts, currentUser);

    setShowSangriaModal(false);
    setSangriaVal('');
    setSangriaObs('');
    addAuditLog(`Sangria de caixa: R$ ${val.toFixed(2)} retirados de ${sangriaAcc}.`);
    setFeedback({ tipo: 'ok', texto: 'Sangria realizada com sucesso!' });
  };

  const caixaFisicoAtual = accounts.filter(a => a.type === 'dinheiro').reduce((sum, a) => sum + a.balance, 0);
  const saldoBancarioAtual = accounts.filter(a => a.type === 'banco' || a.type === 'pix').reduce((sum, a) => sum + a.balance, 0);
  const closedSessions = sessions.filter(s => s.status !== 'Aberto');
  const sessionsWithoutDivergence = closedSessions.filter(s => !s.valorDivergencia || s.valorDivergencia === 0);
  const indiceConciliacao = closedSessions.length > 0 ? Math.round((sessionsWithoutDivergence.length / closedSessions.length) * 100) : 100;

  const filteredSessions = sessions.filter(s => {
    const matchesSearch = 
      (s.abertoPor && s.abertoPor.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (s.fechadoPor && s.fechadoPor.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (s.observacoes && s.observacoes.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (s.data && s.data.includes(searchTerm));

    let matchesStatus = true;
    if (selectedStatus === 'Aberto') matchesStatus = s.status === 'Aberto';
    else if (selectedStatus === 'Aguardando Ratificacao') matchesStatus = s.status === 'Aguardando Ratificacao';
    else if (selectedStatus === 'Ratificado') matchesStatus = s.status === 'Ratificado' || s.status === 'Fechado';
    else if (selectedStatus === 'Correcao Solicitada') matchesStatus = s.status === 'Correcao Solicitada';

    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6" id="controle-caixa-container">
      {/* Header & Main Controls */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Coins className="text-emerald-600 h-6 w-6" />
            Controle de Caixa Físico & Contas da Igreja
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-3xl mt-0.5">
            Abertura de caixa por culto, fechamento com contagem física de cédulas, auditoria de divergências e transferências.
          </p>
        </div>
        
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setShowNormasModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-bold text-xs px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-sm transition cursor-pointer"
          >
            <BookOpen className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <span>Normas</span>
          </button>

          <button
            onClick={() => setShowReportModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-bold text-xs px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-sm transition cursor-pointer"
          >
            <Printer className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span>Imprimir Relatório</span>
          </button>

          {isSessionOpen ? (
            <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 shadow-xs">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-ping" />
              <span>Caixa Ativo Aberto</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-400" />
              <span>Caixa Fechado</span>
            </div>
          )}
        </div>
      </div>

      {feedback && (
        <div className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center gap-2 ${
          feedback.tipo === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'
        }`}>
          {feedback.tipo === 'ok' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertTriangle className="h-4 w-4 shrink-0" />}
          <span>{feedback.texto}</span>
        </div>
      )}

      {/* Card Institucional */}
      <div className="bg-slate-900 text-white rounded-2xl p-5 border border-slate-800 shadow-md">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-3">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-emerald-400" />
            <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400">
              RESPONSABILIDADE INSTITUCIONAL
            </span>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <span className="text-[10px] text-slate-400 block font-semibold uppercase tracking-wider">Proprietário</span>
            <p className="font-extrabold text-slate-100 text-[11px] leading-tight">{SYSTEM_CONFIG.nomeSistema}</p>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 block font-semibold uppercase tracking-wider">Congregação</span>
            <p className="font-bold text-slate-200">AD Brás PB — {currentFilial.name}</p>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 block font-semibold uppercase tracking-wider">Gestores</span>
            <p className="font-bold text-slate-200">
              {currentFilial.tesoureiroLocal || 'Tesoureiro Local'} | {currentFilial.dirigenteLocal || 'Dirigente Local'}
            </p>
          </div>
        </div>
      </div>

      {/* KPI 4 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm flex items-center gap-3.5">
          <div className="p-3 bg-emerald-500/10 text-emerald-600 rounded-xl shrink-0"><Wallet className="h-5 w-5" /></div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Caixa Físico Atual</span>
            <p className="text-base font-extrabold text-slate-900 dark:text-white">
              {caixaFisicoAtual.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm flex items-center gap-3.5">
          <div className="p-3 bg-indigo-500/10 text-indigo-600 rounded-xl shrink-0"><Landmark className="h-5 w-5" /></div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Saldo Bancário & PIX</span>
            <p className="text-base font-extrabold text-slate-900 dark:text-white">
              {saldoBancarioAtual.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm flex items-center gap-3.5">
          <div className="p-3 bg-blue-500/10 text-blue-600 rounded-xl shrink-0"><BarChart3 className="h-5 w-5" /></div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Índice de Conciliação</span>
            <p className="text-base font-extrabold text-slate-900 dark:text-white">{indiceConciliacao}%</p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm flex items-center gap-3.5">
          <div className="p-3 bg-emerald-500/10 text-emerald-600 rounded-xl shrink-0"><ShieldCheck className="h-5 w-5" /></div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Situação do Caixa</span>
            <p className="text-xs font-black text-emerald-600 mt-1">🟢 Conciliado</p>
          </div>
        </div>
      </div>

      {/* Grid de Contas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
        {accounts.map(acc => (
          <div key={acc.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4.5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-slate-400 uppercase">{acc.name}</span>
              {can(currentUser, Permission.BANK_MANAGE, currentFilial.id) && (
                <button onClick={() => handleOpenEditAccount(acc)} className="p-1 text-slate-400 hover:text-indigo-600">
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <h4 className="text-base font-black text-slate-800 dark:text-white mt-2">
              {acc.balance.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
            </h4>
          </div>
        ))}
      </div>

      {/* Ações Operacionais */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl shadow-sm flex flex-wrap gap-3">
        {!isSessionOpen ? (
          <button
            onClick={() => {
              const physicalCash = accounts.find(a => a.id === 'caixa_igreja')?.balance || 0;
              setOpenVal(physicalCash.toString());
              setShowOpenModal(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2.5 text-xs transition"
          >
            <Play className="h-4 w-4" />
            Abrir Caixa de Culto
          </button>
        ) : (
          <button
            onClick={() => {
              const theoreticalCash = accounts.find(a => a.id === 'caixa_igreja')?.balance || 0;
              setCloseVal(theoreticalCash.toString());
              setShowCloseModal(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold px-4 py-2.5 text-xs transition"
          >
            <StopCircle className="h-4 w-4" />
            Conferir e Fechar Caixa
          </button>
        )}

        <button
          onClick={() => setShowTransferModal(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold px-4 py-2.5 text-xs border border-slate-200 transition"
        >
          <ArrowRightLeft className="h-4 w-4" />
          Transferência entre Contas
        </button>

        <button
          onClick={() => setShowSangriaModal(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-amber-50 dark:bg-amber-950/20 text-amber-700 font-bold px-4 py-2.5 text-xs border border-amber-200 transition"
        >
          <ArrowDownCircle className="h-4 w-4" />
          Realizar Sangria
        </button>
      </div>

      {/* Histórico */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
        <div className="border-b border-slate-100 dark:border-slate-800 p-4 flex items-center justify-between">
          <h3 className="font-bold text-xs text-slate-700 dark:text-slate-300 uppercase tracking-wider">Histórico de Fechamentos e Sessões</h3>
          <span className="text-[10px] text-slate-400 font-semibold">{filteredSessions.length} sessões</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-950 text-slate-500 text-[10px] font-bold uppercase border-b">
                <th className="p-4">Data</th>
                <th className="p-4">Abertura</th>
                <th className="p-4">Conferência Física</th>
                <th className="p-4">Divergência</th>
                <th className="p-4">Responsável</th>
                <th className="p-4">Situação</th>
                <th className="p-4">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredSessions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400 text-xs">Nenhuma sessão de caixa encontrada.</td>
                </tr>
              ) : (
                filteredSessions.map(s => (
                  <tr key={s.id} className="hover:bg-slate-50/50">
                    <td className="p-4 font-semibold">{new Date(s.data + 'T12:00:00').toLocaleDateString('pt-BR')}</td>
                    <td className="p-4">{s.valorAbertura.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</td>
                    <td className="p-4 font-semibold">{s.valorFechamento ? s.valorFechamento.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : 'Em andamento'}</td>
                    <td className={`p-4 font-bold ${s.valorDivergencia === 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                      {s.valorDivergencia !== undefined ? s.valorDivergencia.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '-'}
                    </td>
                    <td className="p-4 text-slate-500">{s.fechadoPor || s.abertoPor}</td>
                    <td className="p-4">
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">{s.status}</span>
                    </td>
                    <td className="p-4">
                      {s.status === 'Aguardando Ratificacao' && (can(currentUser, Permission.LOCAL_MANAGER_ACK, currentFilial.id) || currentUser.role === 'PASTOR') && (
                        <button onClick={() => setSelectedSessionToRatify(s)} className="px-3 py-1 bg-indigo-600 text-white font-bold rounded-lg text-[10px]">
                          Ratificar
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Abertura */}
      {showOpenModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <form onSubmit={handleOpenSession} className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl border">
            <h3 className="text-sm font-black uppercase text-slate-900 dark:text-white flex items-center gap-2">
              <Play className="h-4 w-4 text-emerald-600" /> Abrir Caixa de Culto
            </h3>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600">Saldo Inicial em Espécie (R$)</label>
              <input
                type="number"
                step="0.01"
                required
                value={openVal}
                onChange={e => setOpenVal(e.target.value)}
                className="w-full text-xs p-3 rounded-xl border bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600">Observações / Culto</label>
              <input
                type="text"
                value={openObs}
                onChange={e => setOpenObs(e.target.value)}
                placeholder="Ex: Culto de Ensino de Domingo"
                className="w-full text-xs p-3 rounded-xl border bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowOpenModal(false)} className="px-4 py-2 text-xs font-semibold rounded-xl border">Cancelar</button>
              <button type="submit" className="px-5 py-2 text-xs font-bold bg-emerald-600 text-white rounded-xl">Confirmar Abertura</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Fechamento */}
      {showCloseModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <form onSubmit={handleCloseSession} className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl border">
            <h3 className="text-sm font-black uppercase text-slate-900 dark:text-white flex items-center gap-2">
              <StopCircle className="h-4 w-4 text-red-600" /> Conferir e Fechar Caixa
            </h3>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600">Valor Contado em Espécie (R$)</label>
              <input
                type="number"
                step="0.01"
                required
                value={closeVal}
                onChange={e => setCloseVal(e.target.value)}
                className="w-full text-xs p-3 rounded-xl border bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600">Observações do Fechamento</label>
              <input
                type="text"
                value={closeObs}
                onChange={e => setCloseObs(e.target.value)}
                placeholder="Ex: Conferido com o tesoureiro"
                className="w-full text-xs p-3 rounded-xl border bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCloseModal(false)} className="px-4 py-2 text-xs font-semibold rounded-xl border">Cancelar</button>
              <button type="submit" className="px-5 py-2 text-xs font-bold bg-red-600 text-white rounded-xl">Concluir Fechamento</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Transferência */}
      {showTransferModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <form onSubmit={handleTransfer} className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl border">
            <h3 className="text-sm font-black uppercase text-slate-900 dark:text-white flex items-center gap-2">
              <ArrowRightLeft className="h-4 w-4 text-indigo-600" /> Transferência entre Contas
            </h3>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600">Conta de Origem</label>
              <select value={fromAcc} onChange={e => setFromAcc(e.target.value)} className="w-full text-xs p-3 rounded-xl border bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white">
                {accounts.map(a => <option key={a.id} value={a.id}>{a.name} (Saldo: R$ {a.balance.toFixed(2)})</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600">Conta de Destino</label>
              <select value={toAcc} onChange={e => setToAcc(e.target.value)} className="w-full text-xs p-3 rounded-xl border bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white">
                {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600">Valor (R$)</label>
              <input type="number" step="0.01" required value={transferVal} onChange={e => setTransferVal(e.target.value)} className="w-full text-xs p-3 rounded-xl border bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600">Finalidade / Motivo</label>
              <input type="text" required value={transferObs} onChange={e => setTransferObs(e.target.value)} placeholder="Ex: Depósito bancário de dízimos" className="w-full text-xs p-3 rounded-xl border bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowTransferModal(false)} className="px-4 py-2 text-xs font-semibold rounded-xl border">Cancelar</button>
              <button type="submit" className="px-5 py-2 text-xs font-bold bg-indigo-600 text-white rounded-xl">Efetuar Transferência</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Sangria */}
      {showSangriaModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <form onSubmit={handleSangria} className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl border">
            <h3 className="text-sm font-black uppercase text-slate-900 dark:text-white flex items-center gap-2">
              <ArrowDownCircle className="h-4 w-4 text-amber-600" /> Realizar Sangria de Caixa
            </h3>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600">Conta de Origem</label>
              <select value={sangriaAcc} onChange={e => setSangriaAcc(e.target.value)} className="w-full text-xs p-3 rounded-xl border bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white">
                {accounts.filter(a => a.type === 'dinheiro').map(a => <option key={a.id} value={a.id}>{a.name} (Saldo: R$ {a.balance.toFixed(2)})</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600">Valor Retirado (R$)</label>
              <input type="number" step="0.01" required value={sangriaVal} onChange={e => setSangriaVal(e.target.value)} className="w-full text-xs p-3 rounded-xl border bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600">Justificativa / Destino</label>
              <input type="text" required value={sangriaObs} onChange={e => setSangriaObs(e.target.value)} placeholder="Ex: Retirada para cofre de segurança" className="w-full text-xs p-3 rounded-xl border bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowSangriaModal(false)} className="px-4 py-2 text-xs font-semibold rounded-xl border">Cancelar</button>
              <button type="submit" className="px-5 py-2 text-xs font-bold bg-amber-600 text-white rounded-xl">Concluir Sangria</button>
            </div>
          </form>
        </div>
      )}

      {/* Sensitive Action Dialog */}
      <SensitiveActionDialog
        isOpen={sensitiveDialog.isOpen}
        onClose={() => setSensitiveDialog(prev => ({ ...prev, isOpen: false }))}
        onConfirm={sensitiveDialog.onConfirm}
        title={sensitiveDialog.title}
        description={sensitiveDialog.description}
        permission={sensitiveDialog.permission}
        currentUser={currentUser}
        actionDetails={sensitiveDialog.actionDetails}
      />
    </div>
  );
}
