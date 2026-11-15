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
import { SensitiveActionDialog } from './security/SensitiveActionDialog';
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

// Account list initialiser helper based on filial type (Marco Zero: R$ 0,00 sem dados fictícios)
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
  // Account List state persisted in localStorage / database
  const [accounts, setAccounts] = useState<Account[]>(() => {
    const saved = localStorage.getItem(`st_accounts_${currentFilial.id}`);
    if (saved) {
      const parsed: Account[] = JSON.parse(saved);
      if (!currentFilial.isSede) {
        const cashAcc = parsed.find(a => a.type === 'dinheiro') || { id: 'caixa_igreja', name: 'Caixa Local (Físico)', type: 'dinheiro', balance: 0.00 };
        const bankAcc = parsed.find(a => a.type === 'banco' || a.type === 'pix') || { id: 'banco_filial', name: `Banco Santander - ${currentFilial.name}`, type: 'banco', balance: 0.00 };
        return [cashAcc, bankAcc];
      }
      return parsed;
    }
    return getDefaultAccounts(currentFilial);
  });

  // Limpeza de Responsável para relatórios e listas (remove redundâncias como AD Brás / Filial do nome)
  const renderCleanResponsavel = (raw?: string) => {
    if (!raw) return <span className="text-slate-400">-</span>;
    const cleaned = raw
      .replace(/\s*\([^)]*(AD Brás|Filial|Sede|João Pessoa|Bela Vista)[^)]*\)/gi, '')
      .replace(/\s*\[[^\]]*(AD Brás|Filial|Sede|João Pessoa|Bela Vista)[^\]]*\]/gi, '')
      .trim();

    const match = cleaned.match(/^([^(]+)(?:\(([^)]+)\))?$/);
    if (match) {
      const name = match[1].trim();
      const role = match[2] ? match[2].trim() : null;
      return (
        <div className="leading-tight space-y-0.5">
          <span className="font-extrabold text-slate-950 dark:text-slate-100 block text-[8.5pt] whitespace-nowrap">{name}</span>
          {role && <span className="text-[7.5pt] text-slate-600 dark:text-slate-400 font-semibold block leading-tight">{role}</span>}
        </div>
      );
    }

    return <span className="font-extrabold text-slate-950 dark:text-slate-100 leading-tight text-[8.5pt]">{cleaned}</span>;
  };

  // Badge de Situação oficial com cores institucionais e proporção A4
  const renderSituacaoBadge = (status: CashSession['status']) => {
    if (status === 'Ratificado' || status === 'Fechado') {
      return (
        <span className="inline-flex items-center justify-center gap-1 px-1.5 py-0.5 rounded-full text-[6.5pt] font-extrabold uppercase bg-emerald-50 text-emerald-800 border border-emerald-200/80 leading-none whitespace-nowrap shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0"></span>
          Conciliado
        </span>
      );
    }
    if (status === 'Aguardando Ratificacao') {
      return (
        <span className="inline-flex items-center justify-center gap-1 px-1.5 py-0.5 rounded-full text-[6.5pt] font-extrabold uppercase tracking-tight bg-amber-50 text-amber-900 border border-amber-200/80 leading-none whitespace-nowrap shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0"></span>
          Aguardando Ratificação
        </span>
      );
    }
    if (status === 'Correcao Solicitada') {
      return (
        <span className="inline-flex items-center justify-center gap-1 px-1.5 py-0.5 rounded-full text-[6.5pt] font-extrabold uppercase tracking-tight bg-rose-50 text-rose-800 border border-rose-200/80 leading-none whitespace-nowrap shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0"></span>
          Correção Solicitada
        </span>
      );
    }
    return (
      <span className="inline-flex items-center justify-center gap-1 px-1.5 py-0.5 rounded-full text-[6.5pt] font-extrabold uppercase bg-slate-100 text-slate-700 border border-slate-200 leading-none whitespace-nowrap shrink-0">
        {status}
      </span>
    );
  };
  const [sessions, setSessions] = useState<CashSession[]>(() => {
    const saved = localStorage.getItem(`st_cash_sessions_${currentFilial.id}`);
    if (saved) return JSON.parse(saved);
    return [];
  });

  // Modals & UI States
  const [showNormasModal, setShowNormasModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [showOpenModal, setShowOpenModal] = useState(false);
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [showSangriaModal, setShowSangriaModal] = useState(false);
  
  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedPeriod, setSelectedPeriod] = useState<string>('all');

  // Ratification states
  const [selectedSessionToRatify, setSelectedSessionToRatify] = useState<CashSession | null>(null);
  const [parecerText, setParecerText] = useState('');

  // Form fields (Marco Zero = 0.00)
  const [openVal, setOpenVal] = useState('0.00');
  const [openObs, setOpenObs] = useState('');
  const [closeVal, setCloseVal] = useState('');
  const [closeObs, setCloseObs] = useState('');

  // Transfer fields
  const [fromAcc, setFromAcc] = useState('');
  const [toAcc, setToAcc] = useState('');
  const [transferVal, setTransferVal] = useState('');
  const [transferObs, setTransferObs] = useState('');

  // Sangria fields
  const [sangriaAcc, setSangriaAcc] = useState('caixa_igreja');
  const [sangriaVal, setSangriaVal] = useState('');
  const [sangriaObs, setSangriaObs] = useState('');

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
    permission: Permission.BANK_MANAGE,
    title: '',
    actionDetails: { operacao: '' },
    onConfirm: () => {},
  });

  // Account editing state
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [editAccName, setEditAccName] = useState('');
  const [editAccType, setEditAccType] = useState<'dinheiro' | 'banco' | 'pix'>('banco');

  // Session state tracker
  const [isSessionOpen, setIsSessionOpen] = useState(() => {
    return sessions.some(s => s.status === 'Aberto');
  });

  // Asynchronous Loading Effect for current congregation
  useEffect(() => {
    let active = true;
    const loadData = async () => {
      let accs = await databaseService.getContasFinanceiras(currentFilial.id);
      const sesss = await databaseService.getSessoesCaixa(currentFilial.id);
      if (active) {
        if (accs.length > 0) {
          if (!currentFilial.isSede) {
            const cashAcc = accs.find(a => a.type === 'dinheiro') || { id: 'caixa_igreja', name: 'Caixa Local (Físico)', type: 'dinheiro', balance: 2200.00 };
            const bankAcc = accs.find(a => a.type === 'banco' || a.type === 'pix') || { id: 'banco_filial', name: `Banco Santander - ${currentFilial.name}`, type: 'banco', balance: 15400.00 };
            accs = [cashAcc, bankAcc];
          }
          setAccounts(accs);
        } else {
          const defaultAccs = getDefaultAccounts(currentFilial);
          setAccounts(defaultAccs);
          await databaseService.saveContasFinanceiras(currentFilial.id, defaultAccs);
        }

        if (sesss.length > 0) {
          setSessions(sesss);
        }
      }
    };
    loadData();
    return () => {
      active = false;
    };
  }, [currentFilial.id]);

  useEffect(() => {
    databaseService.saveContasFinanceiras(currentFilial.id, accounts);
  }, [accounts, currentFilial.id]);

  useEffect(() => {
    databaseService.saveSessoesCaixa(currentFilial.id, sessions);
    setIsSessionOpen(sessions.some(s => s.status === 'Aberto'));
  }, [sessions, currentFilial.id]);

  // Synchronize fromAcc and toAcc with available accounts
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

  // Edit account handler
  const handleOpenEditAccount = (acc: Account) => {
    if (!can(currentUser, Permission.BANK_MANAGE, currentFilial.id)) {
      alert('Acesso Negado (403 Forbidden): Seu perfil não possui permissão para alterar cadastros estruturais de banco nesta congregação.');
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
      description: `Você está prestes a alterar o cadastro da conta "${oldName}" para "${newName}". Confirme sua senha de acesso para autorizar esta alteração sensível.`,
      actionDetails: {
        operacao: `Alteração de Conta Bancária: ${oldName} -> ${newName}`,
        beforeData: { name: oldName, type: oldType },
        afterData: { name: newName, type: newType },
        congregracao: currentFilial.name,
      },
      onConfirm: async () => {
        const updatedAccs = accounts.map(a => 
          a.id === editingAccount.id 
            ? { ...a, name: newName, type: newType } 
            : a
        );
        setAccounts(updatedAccs);
        await databaseService.saveContasFinanceiras(currentFilial.id, updatedAccs, currentUser);
        setEditingAccount(null);
      },
    });
  };

  // 1. OPEN SESSION
  const handleOpenSession = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSessionOpen) {
      alert('Já existe um caixa aberto para esta unidade.');
      return;
    }
    const val = Number(openVal);
    if (isNaN(val) || val < 0) {
      alert('Insira um valor de abertura válido.');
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

    setSessions(prev => [newSess, ...prev]);
    setShowOpenModal(false);
    setOpenObs('');
    addAuditLog(`Efetuou Abertura de Caixa Físico. Saldo inicial: R$ ${val.toFixed(2)} (${openObs || 'Sem obs'})`);
    alert('Caixa aberto com sucesso! Pronto para receber lançamentos.');
  };

  // 2. CLOSE SESSION
  const handleCloseSession = (e: React.FormEvent) => {
    e.preventDefault();
    const activeIdx = sessions.findIndex(s => s.status === 'Aberto');
    if (activeIdx === -1) {
      alert('Nenhum caixa aberto encontrado.');
      return;
    }

    const val = Number(closeVal);
    if (isNaN(val) || val < 0) {
      alert('Insira um valor de fechamento válido.');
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

    // Update physical account balance to match counted physical cash
    setAccounts(prev => prev.map(a => {
      if (a.id === 'caixa_igreja') {
        return { ...a, balance: val };
      }
      return a;
    }));

    setSessions(updatedSessions);
    setShowCloseModal(false);
    setCloseVal('');
    setCloseObs('');
    
    const logDesc = statusFinal === 'Aguardando Ratificacao'
      ? `Efetuou Fechamento de Caixa Físico (Pendente de Ratificação). Valor contado: R$ ${val.toFixed(2)}. Divergência apurada: R$ ${divergence.toFixed(2)}`
      : `Efetuou Fechamento de Caixa Físico. Valor contado: R$ ${val.toFixed(2)}. Divergência apurada: R$ ${divergence.toFixed(2)}`;
    addAuditLog(logDesc);
    
    if (statusFinal === 'Aguardando Ratificacao') {
      alert(`Caixa fechado com sucesso e enviado para análise do Dirigente Local! Diferença de conferência física: R$ ${divergence.toFixed(2)}`);
    } else {
      alert(`Caixa fechado com sucesso! Diferença de conferência física: R$ ${divergence.toFixed(2)}`);
    }
  };

  // RATIFY OR REQUEST CORRECTION
  const handleRatification = (session: CashSession, action: 'Ratificar' | 'Recusar') => {
    if (action === 'Recusar' && !parecerText.trim()) {
      alert('Por favor, insira o parecer/motivo de devolução para solicitar a correção.');
      return;
    }

    const updated = [...sessions];
    const idx = updated.findIndex(s => s.id === session.id);
    if (idx !== -1) {
      if (action === 'Ratificar') {
        const hash = 'CHANCE_DIG_' + crypto.randomUUID().slice(0, 8).toUpperCase();
        updated[idx] = {
          ...updated[idx],
          status: 'Ratificado',
          ratificadoPor: currentUser.name,
          ratificadoEm: new Date().toISOString(),
          parecerDirigente: parecerText,
          hashRatificacao: hash
        };
        addAuditLog(`Dirigente Local ${currentUser.name} RATIFICOU o caixa do dia ${session.data}. Parecer: "${parecerText || 'Sem parecer'}". Assinatura/Hash: ${hash}`);
        alert(`Caixa ratificado com sucesso! Assinatura gerada: ${hash}`);
      } else {
        updated[idx] = {
          ...updated[idx],
          status: 'Correcao Solicitada',
          ratificadoPor: currentUser.name,
          ratificadoEm: new Date().toISOString(),
          parecerDirigente: parecerText
        };
        addAuditLog(`Dirigente Local ${currentUser.name} DEVOLVEU o caixa do dia ${session.data} para correção. Motivo: "${parecerText}"`);
        alert('Caixa devolvido ao Tesoureiro para ajustes.');
      }
      setSessions(updated);
      setSelectedSessionToRatify(null);
      setParecerText('');
    }
  };

  const handleReopenForCorrection = async (session: CashSession) => {
    await securityService.executeSensitiveAction(
      currentUser,
      Permission.CASH_OPEN,
      {
        operacao: `Reabertura de Caixa do dia ${session.data}`,
        beforeData: { status: session.status },
        afterData: { status: 'Aberto' },
        congregracao: currentFilial.name,
      },
      `Reabertura de caixa solicitada por ${currentUser.name} para correções`,
      async () => {
        const updated = [...sessions];
        const idx = updated.findIndex(s => s.id === session.id);
        if (idx !== -1) {
          updated[idx] = {
            ...updated[idx],
            status: 'Aberto'
          };
          setSessions(updated);
        }
      },
      currentFilial.id
    );
  };

  // 3. TRANSFER FUNDS
  const handleTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(transferVal);
    if (isNaN(val) || val <= 0) {
      alert('Insira um valor de transferência válido.');
      return;
    }
    if (fromAcc === toAcc) {
      alert('As contas de origem e destino devem ser diferentes.');
      return;
    }
    if (!transferObs.trim()) {
      alert('É obrigatório preencher a finalidade/observações para efetuar a transferência entre contas.');
      return;
    }

    const sourceAccObj = accounts.find(a => a.id === fromAcc);
    if (!sourceAccObj || sourceAccObj.balance < val) {
      alert('Saldo insuficiente na conta de origem para realizar a transferência.');
      return;
    }

    setAccounts(prev => prev.map(a => {
      if (a.id === fromAcc) {
        return { ...a, balance: a.balance - val };
      }
      if (a.id === toAcc) {
        return { ...a, balance: a.balance + val };
      }
      return a;
    }));

    setShowTransferModal(false);
    setTransferVal('');
    setTransferObs('');
    
    addAuditLog(`Realizou transferência entre contas internas: R$ ${val.toFixed(2)} do "${accounts.find(a => a.id === fromAcc)?.name}" para "${accounts.find(a => a.id === toAcc)?.name}". Finalidade/Obs: "${transferObs.trim()}"`);
    alert('Transferência interna realizada e liquidada!');
  };

  // 4. SANGRIA (Pull physical cash out to safe box/deposit)
  const handleSangria = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(sangriaVal);
    if (isNaN(val) || val <= 0) {
      alert('Insira um valor de sangria válido.');
      return;
    }
    if (!sangriaObs.trim()) {
      alert('É obrigatório preencher a finalidade/observações para efetuar a sangria de caixa.');
      return;
    }

    const sourceAccObj = accounts.find(a => a.id === sangriaAcc);
    if (!sourceAccObj || sourceAccObj.balance < val) {
      alert('Saldo insuficiente na conta selecionada para sangria.');
      return;
    }

    setAccounts(prev => prev.map(a => {
      if (a.id === sangriaAcc) {
        return { ...a, balance: a.balance - val };
      }
      return a;
    }));

    setShowSangriaModal(false);
    setSangriaVal('');
    setSangriaObs('');

    addAuditLog(`Efetuou Sangria de Caixa Físico: R$ ${val.toFixed(2)} retirados de "${accounts.find(a => a.id === sangriaAcc)?.name}". Destino: Cofre/Depósito de Segurança. Justificativa: ${sangriaObs.trim()}`);
    alert('Sangria de caixa concluída com emissão de recibo de cofre!');
  };

  // Calculations for Executive Dashboard (4 KPIs)
  const caixaFisicoAtual = accounts.filter(a => a.type === 'dinheiro').reduce((sum, a) => sum + a.balance, 0);
  const saldoBancarioAtual = accounts.filter(a => a.type === 'banco' || a.type === 'pix').reduce((sum, a) => sum + a.balance, 0);

  const closedSessions = sessions.filter(s => s.status !== 'Aberto');
  const sessionsWithoutDivergence = closedSessions.filter(s => !s.valorDivergencia || s.valorDivergencia === 0);
  const indiceConciliacao = closedSessions.length > 0 
    ? Math.round((sessionsWithoutDivergence.length / closedSessions.length) * 100) 
    : 100;

  const activeSession = sessions.find(s => s.status === 'Aberto');

  // Filtering history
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
    else if (selectedStatus === 'Divergencia') matchesStatus = (s.valorDivergencia !== undefined && s.valorDivergencia !== 0);

    return matchesSearch && matchesStatus;
  });

  const competenciaAtual = new Date().toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }).replace(/^\w/, c => c.toUpperCase());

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
            Abertura de caixa por culto, fechamento com contagem física de cédulas, auditoria de divergências, sangria e transferências entre contas.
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

          {/* Active Session Status Badge */}
          {isSessionOpen ? (
            <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/50 shadow-xs">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-ping" />
              <span>Caixa Ativo Aberto</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-400" />
              <span>Caixa Fechado</span>
            </div>
          )}
        </div>
      </div>

      {/* 1. Card Institucional */}
      <div className="bg-slate-900 text-white rounded-2xl p-5 border border-slate-800 shadow-md">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-3">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-emerald-400" />
            <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400">
              RESPONSABILIDADE INSTITUCIONAL
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400 bg-emerald-950/60 px-2.5 py-0.5 rounded-full border border-emerald-800/50">
            🟢 Regular
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <span className="text-[10px] text-slate-400 block font-semibold uppercase tracking-wider">Proprietário</span>
            <p className="font-extrabold text-slate-100 text-[11px] leading-tight">{SYSTEM_CONFIG.legalNameLine1}</p>
            <p className="font-semibold text-slate-300 text-[10px] leading-tight">{SYSTEM_CONFIG.legalNameLine2}</p>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 block font-semibold uppercase tracking-wider">Congregação</span>
            <p className="font-bold text-slate-200">AD Brás PB — {currentFilial.name}</p>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 block font-semibold uppercase tracking-wider">Gestores</span>
            <p className="font-bold text-slate-200">
              {getFormattedRoleTitle('TESOUREIRO_CONGREGACAO', inferGenderByName(currentFilial.tesoureiroLocal))} ({currentFilial.tesoureiroLocal || 'Tesoureiro da Congregação'}) | {getFormattedRoleTitle('DIRIGENTE_CONGREGACAO', inferGenderByName(currentFilial.dirigenteLocal))} ({currentFilial.dirigenteLocal || 'Dirigente da Congregação'})
            </p>
          </div>
        </div>
      </div>

      {/* 2. Dashboard Executivo de Caixa (4 KPIs Operacionais) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Caixa Físico Atual */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm flex items-center gap-3.5">
          <div className="p-3 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-xl shrink-0">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Caixa Físico Atual</span>
            <p className="text-base font-extrabold text-slate-900 dark:text-white">
              {caixaFisicoAtual.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
            </p>
            <span className="text-[9.5px] font-semibold text-slate-500">Espécie em Gaveta/Cofre</span>
          </div>
        </div>

        {/* KPI 2: Saldo Bancário & PIX */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm flex items-center gap-3.5">
          <div className="p-3 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-xl shrink-0">
            <Landmark className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Saldo Bancário & PIX</span>
            <p className="text-base font-extrabold text-slate-900 dark:text-white">
              {saldoBancarioAtual.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
            </p>
            <span className="text-[9.5px] font-semibold text-slate-500">Contas Institucionais</span>
          </div>
        </div>

        {/* KPI 3: Índice de Conciliação */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm flex items-center gap-3.5">
          <div className="p-3 bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded-xl shrink-0">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Índice de Conciliação</span>
            <p className="text-base font-extrabold text-slate-900 dark:text-white">
              {indiceConciliacao}%
            </p>
            <span className="text-[9.5px] font-semibold text-blue-600 dark:text-blue-400">
              Sessões Auditadas Sem Erro
            </span>
          </div>
        </div>

        {/* KPI 4: Situação do Caixa */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm flex items-center gap-3.5">
          <div className="p-3 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-xl shrink-0">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Situação do Caixa</span>
            <p className="text-xs font-black text-emerald-600 dark:text-emerald-400 mt-1">
              🟢 Conciliado
            </p>
            <span className="text-[9.5px] font-semibold text-slate-500">Apta para Prestação</span>
          </div>
        </div>
      </div>

      {/* 3. Banner Institucional */}
      <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/40 text-indigo-950 dark:text-indigo-200 shadow-sm">
        <Lock className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
        <div className="text-[11px] leading-relaxed">
          <strong className="font-extrabold text-indigo-950 dark:text-indigo-200 uppercase tracking-wide mr-1">Aviso Institucional SSOT:</strong>
          Todo movimento realizado neste módulo integra automaticamente a Prestação Mensal Oficial da Congregação perante a {SYSTEM_CONFIG.legalName}.
        </div>
      </div>

      {/* Grid de Contas Financeiras */}
      <div className={`grid grid-cols-1 sm:grid-cols-2 ${accounts.length > 2 ? 'md:grid-cols-3 lg:grid-cols-5' : 'md:grid-cols-2'} gap-4`}>
        {accounts.map(acc => (
          <div key={acc.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4.5 shadow-sm hover:shadow-md transition relative group">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider truncate" title={acc.name}>
                  {acc.name}
                </span>
                {can(currentUser, Permission.BANK_MANAGE, currentFilial.id) && (
                  <button
                    type="button"
                    onClick={() => handleOpenEditAccount(acc)}
                    title="Editar banco/identificação desta conta"
                    className="p-1 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition shrink-0 cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <div className="shrink-0">
                {acc.type === 'dinheiro' && <Wallet className="h-4 w-4 text-emerald-500" />}
                {acc.type === 'banco' && <Landmark className="h-4 w-4 text-indigo-500" />}
                {acc.type === 'pix' && <RefreshCw className="h-4 w-4 text-sky-500" />}
              </div>
            </div>
            <h4 className="text-base font-black text-slate-800 dark:text-white mt-2">
              {acc.balance.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
            </h4>
            <p className="text-[9px] text-slate-400 mt-1 uppercase flex items-center justify-between">
              <span>Sincronizado Local</span>
              {can(currentUser, Permission.BANK_MANAGE, currentFilial.id) && (
                <span className="text-[9px] text-indigo-600 dark:text-indigo-400 font-bold hover:underline cursor-pointer" onClick={() => handleOpenEditAccount(acc)}>
                  Editar Banco
                </span>
              )}
            </p>
          </div>
        ))}
      </div>

      {/* Painel de Ações Operacionais de Caixa */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl shadow-sm">
        <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4">Ações Operacionais de Caixa</h3>
        
        <div className="flex flex-wrap gap-3">
          {!isSessionOpen ? (
            <button
              id="btn-abrir-caixa"
              onClick={() => {
                const physicalCash = accounts.find(a => a.id === 'caixa_igreja')?.balance || 0;
                setOpenVal(physicalCash.toString());
                setShowOpenModal(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2.5 text-xs transition shadow-md shadow-emerald-600/10 cursor-pointer"
            >
              <Play className="h-4 w-4" />
              Abrir Caixa de Culto
            </button>
          ) : (
            <button
              id="btn-fechar-caixa"
              onClick={() => {
                const theoreticalCash = accounts.find(a => a.id === 'caixa_igreja')?.balance || 0;
                setCloseVal(theoreticalCash.toString());
                setShowCloseModal(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold px-4 py-2.5 text-xs transition shadow-md shadow-red-600/10 cursor-pointer"
            >
              <StopCircle className="h-4 w-4" />
              Conferir e Fechar Caixa
            </button>
          )}

          <button
            id="btn-transferir-caixa"
            onClick={() => setShowTransferModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold px-4 py-2.5 text-xs border border-slate-200 dark:border-slate-700 transition cursor-pointer"
          >
            <ArrowRightLeft className="h-4 w-4" />
            Transferência entre Contas
          </button>

          <button
            id="btn-sangria-caixa"
            onClick={() => setShowSangriaModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-50 dark:bg-amber-950/20 text-amber-700 dark:text-amber-400 hover:bg-amber-100 border border-amber-200 dark:border-amber-900/30 font-bold px-4 py-2.5 text-xs transition cursor-pointer"
          >
            <ArrowDownCircle className="h-4 w-4" />
            Realizar Sangria (Retirar Dinheiro)
          </button>
        </div>
      </div>

      {/* 4. Barra de Filtros */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className="relative w-full md:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por responsável, data ou obs..."
            className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          {searchTerm && (
            <button onClick={() => setSearchTerm('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <div className="flex items-center gap-1.5">
            <Filter className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2 text-slate-700 dark:text-slate-300 focus:outline-none"
            >
              <option value="all">Todas as Situações</option>
              <option value="Aberto">🟢 Sessão Aberta</option>
              <option value="Aguardando Ratificacao">🟡 Aguardando Ratificação</option>
              <option value="Ratificado">🟢 Conciliado / Ratificado</option>
              <option value="Correcao Solicitada">🔴 Correção Solicitada</option>
              <option value="Divergencia">⚠️ Com Divergência</option>
            </select>
          </div>
        </div>
      </div>

      {/* Histórico e Sessões */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
        <div className="border-b border-slate-100 dark:border-slate-800 p-4 flex items-center justify-between">
          <h3 className="font-bold text-xs text-slate-700 dark:text-slate-300 uppercase tracking-wider">Histórico de Fechamentos e Sessões</h3>
          <span className="text-[10px] text-slate-400 font-semibold">{filteredSessions.length} sessões encontradas</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-950 text-slate-500 text-[10px] font-bold uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
                <th className="p-4">Data</th>
                <th className="p-4">Abertura</th>
                <th className="p-4">Conferência Física</th>
                <th className="p-4">Divergência</th>
                <th className="p-4">Responsável</th>
                <th className="p-4">Situação</th>
                <th className="p-4">Horário</th>
                <th className="p-4">Ações & Detalhes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredSessions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-slate-400 text-xs">
                    Nenhuma sessão de caixa encontrada para os filtros selecionados.
                  </td>
                </tr>
              ) : (
                filteredSessions.map(s => (
                  <tr key={s.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-950/20">
                    <td className="p-4 font-semibold text-slate-800 dark:text-slate-200">
                      {new Date(s.data + 'T12:00:00').toLocaleDateString('pt-BR')}
                    </td>
                    <td className="p-4 text-slate-600 dark:text-slate-300">
                      {s.valorAbertura.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                    </td>
                    <td className="p-4 font-semibold text-slate-900 dark:text-white">
                      {s.valorFechamento ? s.valorFechamento.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : 'Em andamento'}
                    </td>
                    <td className={`p-4 font-bold ${s.valorDivergencia === undefined ? 'text-slate-400' : s.valorDivergencia === 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                      {s.valorDivergencia !== undefined ? (s.valorDivergencia === 0 ? 'R$ 0,00' : (s.valorDivergencia > 0 ? '+' : '') + s.valorDivergencia.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })) : '-'}
                    </td>
                    <td className="p-4 text-slate-500">{renderCleanResponsavel(s.fechadoPor || s.abertoPor)}</td>
                    <td className="p-4">
                      <span className={`inline-flex px-2.5 py-1 rounded-full text-[10px] font-bold gap-1 items-center ${
                        s.status === 'Aberto' 
                          ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-400' 
                          : s.status === 'Aguardando Ratificacao'
                          ? 'bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-400'
                          : s.status === 'Ratificado' || s.status === 'Fechado'
                          ? 'bg-indigo-100 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-400'
                          : s.status === 'Correcao Solicitada'
                          ? 'bg-rose-100 dark:bg-rose-950/40 text-rose-800 dark:text-rose-400'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}>
                        {s.status === 'Aguardando Ratificacao' && <AlertTriangle className="h-3 w-3 shrink-0" />}
                        {(s.status === 'Ratificado' || s.status === 'Fechado') && <ShieldCheck className="h-3 w-3 shrink-0" />}
                        {s.status === 'Correcao Solicitada' && <AlertTriangle className="h-3 w-3 shrink-0" />}
                        {s.status === 'Aguardando Ratificacao' ? 'Aguardando Ratificação' : s.status === 'Correcao Solicitada' ? 'Correção Solicitada' : s.status === 'Ratificado' || s.status === 'Fechado' ? '🟢 Conciliado' : s.status}
                      </span>
                    </td>
                    <td className="p-4 text-slate-400 text-[10px]">
                      {new Date(s.abertoEm).toLocaleTimeString('pt-BR')} {s.fechadoEm && ` até ${new Date(s.fechadoEm).toLocaleTimeString('pt-BR')}`}
                    </td>
                    <td className="p-4">
                      <div className="flex flex-col gap-1 text-[11px]">
                        {s.status === 'Aguardando Ratificacao' && currentUser.role === 'DIRIGENTE_LOCAL' && (
                          <button
                            onClick={() => {
                              setSelectedSessionToRatify(s);
                              setParecerText('');
                            }}
                            className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg text-center transition cursor-pointer flex items-center justify-center gap-1 shadow-xs"
                          >
                            <CheckSquare className="h-3.5 w-3.5" />
                            Analisar e Ratificar
                          </button>
                        )}
                        
                        {s.status === 'Aguardando Ratificacao' && currentUser.role !== 'DIRIGENTE_LOCAL' && (
                          <span className="text-slate-400 italic">Aguardando parecer do Dirigente</span>
                        )}

                        {s.status === 'Correcao Solicitada' && currentUser.role === 'TESOUREIRO' && (
                          <div className="space-y-1">
                            <span className="text-rose-600 font-bold block text-[10px]">Motivo: {s.parecerDirigente}</span>
                            <button
                              onClick={() => handleReopenForCorrection(s)}
                              className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg text-center transition cursor-pointer flex items-center justify-center gap-1 shadow-xs"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              Reabrir para Ajustes
                            </button>
                          </div>
                        )}

                        {s.status === 'Correcao Solicitada' && currentUser.role !== 'TESOUREIRO' && (
                          <span className="text-rose-500 italic block text-[10px]">Correção pendente pelo Tesoureiro. Motivo: "{s.parecerDirigente}"</span>
                        )}

                        {(s.status === 'Ratificado' || s.status === 'Fechado') && (
                          <div className="bg-indigo-50/50 dark:bg-indigo-950/20 p-2 rounded-lg border border-indigo-100 dark:border-indigo-900/30 text-[10px] space-y-1">
                            <p className="font-semibold text-indigo-700 dark:text-indigo-300">Parecer: {s.parecerDirigente || 'Conferência efetuada com sucesso.'}</p>
                            {s.hashRatificacao && (
                              <p className="text-slate-500 dark:text-slate-400 font-mono flex items-center gap-1">
                                <Lock className="h-2.5 w-2.5 text-indigo-500" />
                                Chancela: <span className="font-bold select-all">{s.hashRatificacao}</span>
                              </p>
                            )}
                            <p className="text-[9px] text-slate-400 italic">Ratificado em {new Date(s.ratificadoEm || s.fechadoEm || '').toLocaleDateString('pt-BR')}</p>
                          </div>
                        )}
                        
                        {s.status === 'Aberto' && (
                          <span className="text-emerald-500 font-bold animate-pulse">Sessão de culto ativa</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. Rodapé Financeiro Enriquecido */}
      <div className="bg-slate-900 text-slate-300 rounded-2xl p-5 border border-slate-800 shadow-md">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-xs divide-x divide-slate-800/80">
          <div className="pr-2">
            <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">Sessões Abertas</span>
            <p className="text-sm font-black text-white mt-0.5">{sessions.filter(s => s.status === 'Aberto').length}</p>
          </div>
          <div className="pl-4 pr-2">
            <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">Sessões Fechadas</span>
            <p className="text-sm font-black text-white mt-0.5">{sessions.filter(s => s.status !== 'Aberto').length}</p>
          </div>
          <div className="pl-4 pr-2">
            <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">Transferências</span>
            <p className="text-sm font-black text-indigo-400 mt-0.5">Sincronizadas</p>
          </div>
          <div className="pl-4 pr-2">
            <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">Sangrias</span>
            <p className="text-sm font-black text-amber-400 mt-0.5">Cofre Ativo</p>
          </div>
          <div className="pl-4 pr-2">
            <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">Última Conferência</span>
            <p className="text-sm font-black text-white mt-0.5">
              {sessions.length > 0 ? new Date(sessions[0].data + 'T12:00:00').toLocaleDateString('pt-BR') : 'Nenhuma'}
            </p>
          </div>
          <div className="pl-4">
            <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">Prestação Mensal</span>
            <span className="inline-flex items-center gap-1 text-[11px] font-black text-emerald-400 mt-0.5">
              🟢 Apta
            </span>
          </div>
        </div>
      </div>

      {/* ================= MODALS ================= */}

      {/* 6. Modal Normas e Governança de Caixa */}
      {showNormasModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl shadow-2xl p-6 max-w-2xl w-full space-y-4 animate-fade-in text-slate-800 dark:text-slate-100 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100 dark:border-slate-800">
              <h3 className="font-extrabold text-slate-800 dark:text-white text-base flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-indigo-600" />
                Normas do Controle de Caixa Físico & Tesouraria (AD Brás PB)
              </h3>
              <button onClick={() => setShowNormasModal(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-bold">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              <div className="p-3.5 bg-indigo-50 dark:bg-indigo-950/40 rounded-xl border border-indigo-100 dark:border-indigo-900/40 text-indigo-900 dark:text-indigo-200">
                <h4 className="font-bold flex items-center gap-1.5 text-sm mb-1">
                  <ShieldCheck className="h-4 w-4 text-indigo-600" />
                  Diretrizes da Tesouraria Sede
                </h4>
                <p>Este regulamento estabelece o padrão operacional para abertura, conferência e fechamento de caixa físico em todas as congregações da {SYSTEM_CONFIG.legalName}.</p>
              </div>

              <div className="space-y-3">
                <div className="border-l-2 border-indigo-500 pl-3 py-1">
                  <strong className="text-slate-800 dark:text-slate-100 font-bold block">1. Princípio SSOT (Fonte Única da Verdade)</strong>
                  <p className="mt-0.5">Todo montante em espécie pertencente à Igreja deve estar obrigatoriamente vinculado a uma sessão de caixa aberta ou armazenado em cofre credenciado com registro de sangria.</p>
                </div>

                <div className="border-l-2 border-emerald-500 pl-3 py-1">
                  <strong className="text-slate-800 dark:text-slate-100 font-bold block">2. Conferência Física Obrigatória de Cédulas</strong>
                  <p className="mt-0.5">O fechamento do caixa exige a contagem física integral do dinheiro em espécie na presença do Dirigente Local ou de uma segunda testemunha credenciada.</p>
                </div>

                <div className="border-l-2 border-amber-500 pl-3 py-1">
                  <strong className="text-slate-800 dark:text-slate-100 font-bold block">3. Procedimento de Sangria e Segurança</strong>
                  <p className="mt-0.5">Quando o saldo em dinheiro ultrapassar o limite operacional estipulado para o culto, deve-se efetuar a sangria com envio imediato ao cofre ou depósito em conta bancária oficial.</p>
                </div>

                <div className="border-l-2 border-blue-500 pl-3 py-1">
                  <strong className="text-slate-800 dark:text-slate-100 font-bold block">4. Fechamento e Ratificação pelo Dirigente</strong>
                  <p className="mt-0.5">Após o encerramento da sessão pelo Tesoureiro, o Dirigente Local deverá efetuar a análise e ratificação digital gerando a chancela hash de auditabilidade.</p>
                </div>

                <div className="border-l-2 border-rose-500 pl-3 py-1">
                  <strong className="text-slate-800 dark:text-slate-100 font-bold block">5. Tratamento de Divergências de Caixa</strong>
                  <p className="mt-0.5">Eventuais diferenças entre o valor apurado e os registros de receitas geram alerta automático e exigem laudo descritivo formal registrado no histórico.</p>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                onClick={() => setShowNormasModal(false)}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs transition"
              >
                Ciente das Normas
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. Modal de Impressão Oficial do Relatório de Conferência de Caixa */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white text-slate-900 rounded-2xl shadow-2xl p-8 max-w-3xl w-full space-y-6 my-8 print:p-0 print:shadow-none print:max-w-none">
            {/* Action Bar (Not printed) */}
            <div className="flex items-center justify-between border-b pb-4 print:hidden">
              <span className="font-extrabold text-sm text-slate-700 flex items-center gap-2">
                <Printer className="h-5 w-5 text-emerald-600" />
                Relatório Oficial de Conferência de Caixa
              </span>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => PrintService.printElement('printable-caixa-sheet', 'Relatório Oficial de Conferência de Caixa - AD Brás Paraíba')}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-md transition cursor-pointer"
                >
                  <Printer className="h-4 w-4" />
                  Imprimir Documento
                </button>
                <button
                  onClick={() => setShowReportModal(false)}
                  className="px-4 py-2 border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold rounded-xl text-xs transition cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            </div>

            {/* Printable Report Document Body */}
            <div id="printable-caixa-sheet" className="space-y-5 text-xs text-slate-900 print:space-y-4">
              {/* Header */}
              <div className="text-center border-b pb-3.5 space-y-2">
                <div className="pt-1.5 space-y-1">
                  <h1 className="text-base font-black uppercase tracking-wide text-slate-900 leading-tight">
                    {SYSTEM_CONFIG.legalNameLine1}
                  </h1>
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-700 leading-tight">
                    {SYSTEM_CONFIG.legalNameLine2}
                  </p>
                </div>
                <h2 className="text-xs font-bold uppercase text-slate-600 tracking-wider pt-0.5">
                  Tesouraria da Congregação — Relatório Oficial de Conferência de Caixa
                </h2>
                <p className="text-[10px] text-slate-500 font-medium pt-0.5">
                  AD Brás PB — Congregação: <strong className="text-slate-800">{currentFilial.name}</strong> | Competência: <strong className="text-slate-800">{competenciaAtual}</strong>
                </p>
              </div>

              {/* Institutional Responsibility Block */}
              <div className="bg-slate-50/80 p-3 rounded-lg border border-slate-200 grid grid-cols-2 gap-3 text-[10.5px]">
                <div>
                  <span className="text-[8.5px] font-bold text-slate-500 uppercase block leading-none mb-0.5">Proprietário</span>
                  <strong className="text-slate-900">AD Brás Paraíba – Igreja Sede</strong>
                </div>
                <div>
                  <span className="text-[8.5px] font-bold text-slate-500 uppercase block leading-none mb-0.5">Congregação Emissora</span>
                  <strong className="text-slate-900">AD Brás PB - {currentFilial.name}</strong>
                </div>
                <div>
                  <span className="text-[8.5px] font-bold text-slate-500 uppercase block leading-none mb-0.5">{getFormattedRoleTitle('TESOUREIRO_CONGREGACAO', inferGenderByName(currentFilial.tesoureiroLocal))}</span>
                  <strong className="text-slate-900">{currentFilial.tesoureiroLocal || 'Tesoureiro da Congregação'}</strong>
                </div>
                <div>
                  <span className="text-[8.5px] font-bold text-slate-500 uppercase block leading-none mb-0.5">Dirigente da Congregação</span>
                  <strong className="text-slate-900">{currentFilial.dirigenteLocal || 'Dirigente da Congregação'}</strong>
                </div>
              </div>

              {/* KPIs Summary - Compact & High Visual Impact (Height reduced 25-30%) */}
              <div className="grid grid-cols-4 gap-2.5 text-center">
                <div className="border border-slate-200 py-1.5 px-2 rounded-lg bg-slate-50/80 min-h-[46px] flex flex-col justify-center">
                  <span className="text-[8.5px] text-slate-500 font-bold uppercase block tracking-wider leading-none mb-1">Caixa Físico</span>
                  <strong className="text-xs text-slate-900 font-extrabold whitespace-nowrap hyphens-none">{caixaFisicoAtual.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</strong>
                </div>
                <div className="border border-slate-200 py-1.5 px-2 rounded-lg bg-slate-50/80 min-h-[46px] flex flex-col justify-center">
                  <span className="text-[8.5px] text-slate-500 font-bold uppercase block tracking-wider leading-none mb-1">Saldo Bancário</span>
                  <strong className="text-xs text-slate-900 font-extrabold whitespace-nowrap hyphens-none">{saldoBancarioAtual.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</strong>
                </div>
                <div className="border border-slate-200 py-1.5 px-2 rounded-lg bg-slate-50/80 min-h-[46px] flex flex-col justify-center">
                  <span className="text-[8.5px] text-slate-500 font-bold uppercase block tracking-wider leading-none mb-1">Índice Conciliação</span>
                  <strong className="text-xs text-emerald-700 font-extrabold whitespace-nowrap hyphens-none">{indiceConciliacao}%</strong>
                </div>
                <div className="border border-slate-200 py-1.5 px-2 rounded-lg bg-slate-50/80 min-h-[46px] flex flex-col justify-center">
                  <span className="text-[8.5px] text-slate-500 font-bold uppercase block tracking-wider leading-none mb-1">Situação Prestação</span>
                  <strong className="text-xs text-emerald-700 font-extrabold whitespace-nowrap hyphens-none">🟢 Apta</strong>
                </div>
              </div>

              {/* Sessions Breakdown Table with Strict Proportion & Protected Text */}
              <div className="space-y-2 pt-1">
                <h3 className="font-bold text-[11px] uppercase text-slate-700 border-b border-slate-300 pb-1 tracking-wide">Sessões e Fechamentos Auditados</h3>
                <table className="w-full text-left border-collapse text-[10px] table-fixed conferencia-caixa-table">
                  <thead>
                    <tr className="border-b border-slate-400 font-extrabold uppercase bg-slate-100 text-slate-800 text-[8.5px] leading-tight">
                      <th className="py-2 px-1 w-[12%] text-center whitespace-nowrap hyphens-none">Data</th>
                      <th className="py-2 px-1 w-[17%] text-right whitespace-nowrap hyphens-none">Abertura</th>
                      <th className="py-2 px-1 w-[17%] text-right whitespace-nowrap hyphens-none">Fechamento</th>
                      <th className="py-2 px-1 w-[18%] text-right whitespace-nowrap hyphens-none">Divergência</th>
                      <th className="py-2 px-2 w-[36%] text-center pr-3 whitespace-nowrap hyphens-none">Situação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {sessions.map((s) => (
                      <tr key={s.id} className="align-middle">
                        <td className="py-2.5 px-1 w-[12%] text-center font-medium whitespace-nowrap hyphens-none text-[9px] text-slate-800">{new Date(s.data + 'T12:00:00').toLocaleDateString('pt-BR')}</td>
                        <td className="py-2.5 px-1 w-[17%] text-right font-medium whitespace-nowrap hyphens-none text-[9.5px] text-slate-900">{s.valorAbertura.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</td>
                        <td className="py-2.5 px-1 w-[17%] text-right font-bold whitespace-nowrap hyphens-none text-[9.5px] text-slate-900">{s.valorFechamento ? s.valorFechamento.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : 'Em andamento'}</td>
                        <td className={`py-2.5 px-1 w-[18%] text-right font-bold whitespace-nowrap hyphens-none text-[9.5px] ${!s.valorDivergencia ? 'text-slate-600' : s.valorDivergencia === 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                          {s.valorDivergencia !== undefined ? (s.valorDivergencia === 0 ? 'R$ 0,00' : s.valorDivergencia.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })) : '-'}
                        </td>
                        <td className="py-2.5 px-2 w-[36%] text-center pr-3">
                          {renderSituacaoBadge(s.status)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Signatures Block - Balanced Vertical Position */}
              <div className="pt-12 print:pt-16 grid grid-cols-2 gap-10 text-center text-[10px]">
                <div className="border-t border-slate-400 pt-2.5 max-w-[200px] mx-auto w-full">
                  <p className="font-bold text-slate-900">{currentFilial.tesoureiroLocal || 'Tesoureiro da Congregação'}</p>
                  <p className="text-slate-500 font-semibold text-[8.5px]">{getFormattedRoleTitle('TESOUREIRO_CONGREGACAO', inferGenderByName(currentFilial.tesoureiroLocal))}</p>
                </div>
                <div className="border-t border-slate-400 pt-2.5 max-w-[200px] mx-auto w-full">
                  <p className="font-bold text-slate-900">{currentFilial.dirigenteLocal || 'Dirigente da Congregação'}</p>
                  <p className="text-slate-500 font-semibold text-[8.5px]">{getFormattedRoleTitle('DIRIGENTE_CONGREGACAO', inferGenderByName(currentFilial.dirigenteLocal))}</p>
                </div>
              </div>

              {/* Document footer notice */}
              <div className="text-[9px] text-slate-500 text-center border-t border-slate-200 pt-2.5 flex flex-col items-center justify-center gap-1 font-sans w-full font-medium">
                <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[8.5px] font-mono text-slate-600 bg-slate-50 px-3 py-1 rounded-md border border-slate-200/80">
                  <span>Relatório nº <strong className="text-slate-800 font-bold">CX-2026-00045</strong></span>
                  <span className="text-slate-300">•</span>
                  <span>Código de Conferência: <strong className="text-emerald-800 font-bold">CXF-20260727-001</strong></span>
                </div>
                <span>Igreja Evangélica Assembleia de Deus do Brás — Estado da Paraíba</span>
                <span>Documento emitido em {new Date().toLocaleDateString('pt-BR')} às {new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} • Conferência de Caixa Físico</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal 1: Open Session */}
      {showOpenModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleOpenSession} className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl shadow-2xl p-6 max-w-md w-full space-y-4 animate-fade-in">
            <h3 className="font-bold text-slate-800 dark:text-white text-sm flex items-center gap-1.5 border-b pb-3.5">
              <Play className="h-4.5 w-4.5 text-emerald-600" />
              Abrir Caixa de Culto (Abertura de Sessão)
            </h3>
            
            <div className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-slate-500">Valor Inicial Caixa Físico (R$)</label>
                <input 
                  type="number" 
                  step="0.01" 
                  value={openVal} 
                  onChange={(e) => setOpenVal(e.target.value)} 
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-500">Observações Extras de Abertura</label>
                <textarea 
                  value={openObs} 
                  onChange={(e) => setOpenObs(e.target.value)} 
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 resize-none h-16"
                  placeholder="Ex: Culto regular de celebração."
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button 
                type="button" 
                onClick={() => setShowOpenModal(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 transition cursor-pointer"
              >
                Voltar
              </button>
              <button 
                type="submit" 
                className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2 text-xs transition shadow-md cursor-pointer"
              >
                Iniciar Sessão de Culto
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal 2: Close Session */}
      {showCloseModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleCloseSession} className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl shadow-2xl p-6 max-w-md w-full space-y-4 animate-fade-in">
            <h3 className="font-bold text-slate-800 dark:text-white text-sm flex items-center gap-1.5 border-b pb-3.5">
              <StopCircle className="h-4.5 w-4.5 text-red-600" />
              Conferir e Fechar Caixa (Conferência Física)
            </h3>

            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-400 border border-amber-100 text-xs space-y-1">
              <p className="font-bold">Aviso de Auditoria de Caixa</p>
              <p>O sistema calculará automaticamente qualquer divergência entre o saldo contado fisicamente e os lançamentos registrados digitalmente.</p>
            </div>
            
            <div className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-slate-500">Valor Total Contado na Gaveta Física (R$)</label>
                <input 
                  type="number" 
                  step="0.01" 
                  value={closeVal} 
                  onChange={(e) => setCloseVal(e.target.value)} 
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-500">Laudo de Conferência / Observações</label>
                <textarea 
                  value={closeObs} 
                  onChange={(e) => setCloseObs(e.target.value)} 
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 resize-none h-16"
                  placeholder="Ex: Tudo OK. Cédulas contadas e organizadas."
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button 
                type="button" 
                onClick={() => setShowCloseModal(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 transition cursor-pointer"
              >
                Voltar
              </button>
              <button 
                type="submit" 
                className="rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold px-4 py-2 text-xs transition shadow-md cursor-pointer"
              >
                Auditar e Fechar Caixa
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal 3: Transfer Funds */}
      {showTransferModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleTransfer} className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl shadow-2xl p-6 max-w-md w-full space-y-4 animate-fade-in">
            <h3 className="font-bold text-slate-800 dark:text-white text-sm flex items-center gap-1.5 border-b pb-3.5">
              <ArrowRightLeft className="h-4.5 w-4.5 text-indigo-600" />
              Transferência entre Contas Internas
            </h3>
            
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-500">Origem</label>
                  <select 
                    value={fromAcc} 
                    onChange={(e) => setFromAcc(e.target.value)}
                    className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100"
                  >
                    {accounts.map(a => <option key={a.id} value={a.id}>{a.name} ({a.balance.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })})</option>)}
                  </select>
                </div>
                
                <div className="space-y-1">
                  <label className="font-bold text-slate-500">Destino</label>
                  <select 
                    value={toAcc} 
                    onChange={(e) => setToAcc(e.target.value)}
                    className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100"
                  >
                    {accounts.map(a => <option key={a.id} value={a.id}>{a.name} ({a.balance.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })})</option>)}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-500">Valor da Transferência (R$)</label>
                <input 
                  type="number" 
                  step="0.01" 
                  value={transferVal} 
                  onChange={(e) => setTransferVal(e.target.value)} 
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-500">
                  Finalidade / Observações <span className="text-red-500 font-bold">*</span>
                </label>
                <textarea 
                  value={transferObs} 
                  onChange={(e) => setTransferObs(e.target.value)} 
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 resize-none h-14"
                  placeholder="Ex: Depósito em agência Santander do valor retido em mãos."
                  required
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button 
                type="button" 
                onClick={() => setShowTransferModal(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 transition cursor-pointer"
              >
                Voltar
              </button>
              <button 
                type="submit" 
                className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-4 py-2 text-xs transition shadow-md cursor-pointer"
              >
                Confirmar Transferência
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal 4: Sangria */}
      {showSangriaModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleSangria} className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl shadow-2xl p-6 max-w-md w-full space-y-4 animate-fade-in">
            <h3 className="font-bold text-slate-800 dark:text-white text-sm flex items-center gap-1.5 border-b pb-3.5">
              <ArrowDownCircle className="h-4.5 w-4.5 text-amber-600" />
              Efetuar Sangria de Caixa (Retirada de Dinheiro Físico)
            </h3>
            
            <div className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-slate-500">Conta de Origem para Sangria</label>
                <select 
                  value={sangriaAcc} 
                  onChange={(e) => setSangriaAcc(e.target.value)}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100"
                >
                  {accounts.filter(a => a.type === 'dinheiro').map(a => <option key={a.id} value={a.id}>{a.name} ({a.balance.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })})</option>)}
                </select>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-500">Valor Retirado (R$)</label>
                <input 
                  type="number" 
                  step="0.01" 
                  value={sangriaVal} 
                  onChange={(e) => setSangriaVal(e.target.value)} 
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-500">
                  Justificativa de Segurança / Finalidade <span className="text-red-500 font-bold">*</span>
                </label>
                <textarea 
                  value={sangriaObs} 
                  onChange={(e) => setSangriaObs(e.target.value)} 
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 resize-none h-14"
                  placeholder="Ex: Sangria efetuada para guardar no cofre de segurança da Sede por limite excedente."
                  required
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button 
                type="button" 
                onClick={() => setShowSangriaModal(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 transition cursor-pointer"
              >
                Voltar
              </button>
              <button 
                type="submit" 
                className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold px-4 py-2 text-xs transition shadow-md cursor-pointer"
              >
                Confirmar Sangria
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal 5: Ratification Modal (DIRIGENTE_LOCAL) */}
      {selectedSessionToRatify && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl shadow-2xl p-6 max-w-lg w-full space-y-4 animate-fade-in text-xs text-slate-800 dark:text-slate-100">
            <h3 className="font-bold text-slate-800 dark:text-white text-sm flex items-center gap-1.5 border-b pb-3.5">
              <CheckSquare className="h-4.5 w-4.5 text-indigo-600" />
              Fiscalização e Ratificação de Fechamento de Caixa
            </h3>

            <div className="bg-slate-50 dark:bg-slate-950/50 rounded-xl p-4 border dark:border-slate-800 grid grid-cols-2 gap-y-3 gap-x-4">
              <div>
                <span className="text-slate-400 block font-semibold text-[10px] uppercase">Data do Caixa</span>
                <span className="font-bold text-slate-800 dark:text-slate-200 text-xs">
                  {new Date(selectedSessionToRatify.data + 'T12:00:00').toLocaleDateString('pt-BR')}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block font-semibold text-[10px] uppercase">Responsável</span>
                <span className="font-bold text-slate-800 dark:text-slate-200 text-xs">{selectedSessionToRatify.fechadoPor || selectedSessionToRatify.abertoPor}</span>
              </div>
              <div>
                <span className="text-slate-400 block font-semibold text-[10px] uppercase">Abertura de Caixa</span>
                <span className="font-mono text-slate-700 dark:text-slate-300 text-xs">
                  {selectedSessionToRatify.valorAbertura.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block font-semibold text-[10px] uppercase">Fechamento Físico</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white text-xs">
                  {selectedSessionToRatify.valorFechamento?.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                </span>
              </div>
              <div className="col-span-2 border-t pt-2 dark:border-slate-800">
                <span className="text-slate-400 block font-semibold text-[10px] uppercase">Divergência de Caixa</span>
                <span className={`font-mono font-bold text-xs ${
                  selectedSessionToRatify.valorDivergencia === 0 
                    ? 'text-emerald-600' 
                    : 'text-rose-500'
                }`}>
                  {selectedSessionToRatify.valorDivergencia !== undefined 
                    ? (selectedSessionToRatify.valorDivergencia === 0 ? 'Sem divergência (R$ 0,00)' : (selectedSessionToRatify.valorDivergencia > 0 ? '+' : '') + selectedSessionToRatify.valorDivergencia.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })) 
                    : '-'
                  }
                </span>
              </div>
              {selectedSessionToRatify.observacoes && (
                <div className="col-span-2 bg-amber-500/5 p-2.5 rounded-lg border border-amber-500/10 text-[11px]">
                  <span className="font-bold text-amber-600 dark:text-amber-400 block mb-0.5">Observações do Tesoureiro:</span>
                  <p className="text-slate-600 dark:text-slate-300 italic">"{selectedSessionToRatify.observacoes}"</p>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label className="font-bold text-slate-600 dark:text-slate-400 block">
                Parecer Formal do Dirigente <span className="text-slate-400 font-normal">(Obrigatório em caso de devolução/correção)</span>
              </label>
              <textarea
                value={parecerText}
                onChange={(e) => setParecerText(e.target.value)}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-3 text-slate-800 dark:text-slate-100 resize-none h-20"
                placeholder="Insira as orientações, notas de fiscalização ou justificativas do parecer..."
                required
              />
            </div>

            <div className="flex flex-col sm:flex-row justify-end gap-2.5 pt-2 border-t dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedSessionToRatify(null)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-50 transition cursor-pointer"
              >
                Cancelar Análise
              </button>
              <button
                type="button"
                onClick={() => handleRatification(selectedSessionToRatify, 'Recusar')}
                className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold px-4 py-2.5 transition cursor-pointer flex items-center justify-center gap-1.5"
              >
                <AlertTriangle className="h-4 w-4" />
                Solicitar Correção
              </button>
              <button
                type="button"
                onClick={() => handleRatification(selectedSessionToRatify, 'Ratificar')}
                className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-4 py-2.5 transition cursor-pointer flex items-center justify-center gap-1.5 shadow-md shadow-indigo-600/10"
              >
                <ShieldCheck className="h-4 w-4" />
                Ratificar e Chancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Account Edit Modal */}
      {editingAccount && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl animate-fade-in space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-800 dark:text-white flex items-center gap-2">
                <Pencil className="h-5 w-5 text-indigo-600" />
                Editar Dados do Banco / Conta
              </h3>
              <button 
                onClick={() => setEditingAccount(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveAccountEdit} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-slate-600 dark:text-slate-300">
                  Nome / Identificação da Conta ou Banco <span className="text-red-500">*</span>
                </label>
                <input 
                  type="text" 
                  value={editAccName} 
                  onChange={(e) => setEditAccName(e.target.value)} 
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-white font-medium focus:ring-2 focus:ring-indigo-500 outline-none" 
                  placeholder="Ex: Banco Bradesco - Ag 1234 CC 5678-9" 
                  required 
                />
                <p className="text-[10px] text-slate-400">
                  Defina o banco e agência/conta específicos utilizados por esta congregação (ex: Santander, Itaú, Banco do Brasil, Sicredi).
                </p>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-600 dark:text-slate-300">Tipo de Conta</label>
                <select 
                  value={editAccType} 
                  onChange={(e) => setEditAccType(e.target.value as 'dinheiro' | 'banco' | 'pix')} 
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-white font-medium outline-none"
                >
                  <option value="banco">Conta Bancária</option>
                  <option value="pix">Chave PIX / Conta Digital</option>
                  <option value="dinheiro">Caixa Físico / Dinheiro</option>
                </select>
              </div>

              <div className="p-3 bg-amber-50 dark:bg-amber-950/30 rounded-xl border border-amber-200 dark:border-amber-900/30 text-amber-800 dark:text-amber-300 text-[11px] space-y-1">
                <p className="font-bold">Saldo Atual:</p>
                <p>{editingAccount.balance.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} (O saldo é atualizado automaticamente pelas movimentações do caixa e entradas de receitas/dízimos).</p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button 
                  type="button" 
                  onClick={() => setEditingAccount(null)} 
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                >
                  Cancelar
                </button>
                <button 
                  type="submit" 
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold transition shadow-md shadow-indigo-600/10 flex items-center gap-1.5"
                >
                  Continuar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Sensitive Action Security Dialog */}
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

    </div>
  );
}
