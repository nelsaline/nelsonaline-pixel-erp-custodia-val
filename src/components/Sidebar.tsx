import {
  LayoutDashboard,
  PiggyBank,
  Users,
  Receipt,
  CalendarClock,
  FileSpreadsheet,
  History,
  Database,
  ClipboardCheck,
  ChevronRight,
  ShieldCheck,
  RefreshCw,
  TrendingUp,
  Target,
  Smartphone,
  Coins,
  Package,
  Building2,
  BrainCircuit,
  Sparkles,
} from 'lucide-react';
import { User } from '../types';
import { CONFIG_INSTITUCIONAL } from '../config/institucional';
import { canAccessTab } from '../lib/permissions';
import { getFormattedRoleTitle, inferGenderByName } from '../utils/roleUtils';

export type TabId =
  | 'tesouraria-facil'
  | 'dashboard'
  | 'caixas'
  | 'receitas'
  | 'dizimistas'
  | 'despesas'
  | 'retificacoes'
  | 'contas-pagar'
  | 'patrimonio'
  | 'prestacoes'
  | 'conciliacao'
  | 'fluxo-projetado'
  | 'orcamento'
  | 'projecao-ia'
  | 'relatorios'
  | 'auditoria'
  | 'usuarios'
  | 'configuracoes'
  | 'supabase'
  | 'pwa';

interface SidebarProps {
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
  currentUser: User;
  onChangePasswordClick?: () => void;
}

export default function Sidebar({
  activeTab,
  setActiveTab,
  currentUser,
  onChangePasswordClick,
}: SidebarProps) {
  const isSedeExecutive =
    currentUser.filialId === 'SEDE' &&
    ['ADMIN', 'ADMIN_GERAL', 'PASTOR', 'TESOUREIRO', 'SEGUNDO_TESOUREIRO'].includes(
      currentUser.role
    );

  const menuItems = [
    {
      id: 'tesouraria-facil' as TabId,
      label: currentUser.filialId === 'SEDE' ? 'Tesouraria da Sede' : 'Tesouraria Fácil',
      icon: Sparkles,
      description:
        currentUser.filialId === 'SEDE'
          ? 'Painel diário e lançamentos da igreja sede'
          : 'Painel diário e central de pendências da congregação',
    },
    {
      id: 'dashboard' as TabId,
      label: isSedeExecutive ? 'Gestão do Campo' : 'Visão Geral',
      icon: LayoutDashboard,
      description: isSedeExecutive
        ? 'Painel executivo e consolidação das congregações'
        : 'Painel executivo financeiro',
    },
    {
      id: 'caixas' as TabId,
      label: 'Controle de Caixa Físico',
      icon: Coins,
      description: 'Abertura, fechamento e sangria de caixas',
    },
    {
      id: 'receitas' as TabId,
      label: 'Lançar Receitas',
      icon: PiggyBank,
      description: 'Dízimos, ofertas e doações',
    },
    {
      id: 'dizimistas' as TabId,
      label: 'Controle de Dizimistas',
      icon: Users,
      description: 'Cadastro e históricos individuais',
    },
    {
      id: 'despesas' as TabId,
      label: 'Lançar Despesas',
      icon: Receipt,
      description: 'Pagamentos, compras e insumos',
    },
    {
      id: 'retificacoes' as TabId,
      label: 'Homologações & Retificações',
      icon: ShieldCheck,
      description: 'Cockpit de homologação financeira da Sede',
    },
    {
      id: 'contas-pagar' as TabId,
      label: 'Contas a Pagar',
      icon: CalendarClock,
      description: 'Alertas e contas recorrentes',
    },
    {
      id: 'patrimonio' as TabId,
      label: 'Patrimônio Essencial',
      icon: Package,
      description: 'MVP de controle patrimonial',
    },
    {
      id: 'prestacoes' as TabId,
      label: isSedeExecutive ? 'Aprovar Prestações' : 'Prestação Mensal',
      icon: ClipboardCheck,
      description: isSedeExecutive
        ? 'Análise de envios das filiais'
        : 'Enviar contas e conferir prestação mensal',
    },
    {
      id: 'relatorios' as TabId,
      label: 'Relatórios & Exportar',
      icon: FileSpreadsheet,
      description: 'Balancete, DRE, CSV, Excel, PDF',
    },
    {
      id: 'conciliacao' as TabId,
      label: 'Conciliação Bancária',
      icon: RefreshCw,
      description: 'Importação OFX/PDF e reconciliação',
    },
    {
      id: 'fluxo-projetado' as TabId,
      label: 'Fluxo Caixa Projetado',
      icon: TrendingUp,
      description: 'Prospecção preditiva de 30/60/90 dias',
    },
    {
      id: 'orcamento' as TabId,
      label: 'Orçamento Anual',
      icon: Target,
      description: 'Definição e acompanhamento de limites',
    },
    {
      id: 'projecao-ia' as TabId,
      label: 'Projeção Preditiva IA',
      icon: BrainCircuit,
      description: 'Previsão orçamentária via Gemini',
    },
    {
      id: 'auditoria' as TabId,
      label: 'Auditoria de Ações',
      icon: History,
      description: 'Rastreamento de logs e trilha',
    },
    {
      id: 'usuarios' as TabId,
      label: 'Usuários & Convites',
      icon: Users,
      description: 'Emitir convites e homologar contas',
    },
    {
      id: 'configuracoes' as TabId,
      label: 'Dados da Instituição',
      icon: Building2,
      description: 'CNPJ, Endereço, Sede e Congregações',
    },
    {
      id: 'supabase' as TabId,
      label: 'Supabase & RLS',
      icon: Database,
      description: 'Estrutura SQL e regras de segurança',
    },
    {
      id: 'pwa' as TabId,
      label: 'Instalar App & Offline',
      icon: Smartphone,
      description: 'PWA, Offline, Push e Sincronização',
    },
  ].filter((item) => canAccessTab(currentUser, item.id));

  const roleBadgeLabel =
    currentUser.role === 'ADMIN_TI'
      ? 'Administrador Técnico (TI)'
      : currentUser.role === 'ADMIN_GERAL'
        ? 'Administrador Geral'
        : currentUser.role === 'ADMIN'
          ? 'Administrador (Sede)'
          : currentUser.role === 'PASTOR'
            ? currentUser.filialId === 'SEDE'
              ? getFormattedRoleTitle('PASTOR_PRESIDENTE', inferGenderByName(currentUser.name))
              : 'Pastor Local'
            : currentUser.role === 'DIRIGENTE_LOCAL'
              ? getFormattedRoleTitle('DIRIGENTE_CONGREGACAO', inferGenderByName(currentUser.name))
              : currentUser.role === 'SEGUNDO_TESOUREIRO'
                ? currentUser.filialId === 'SEDE'
                  ? '2º Tesoureiro da Sede'
                  : '2º Tesoureiro da Congregação'
                : currentUser.filialId === 'SEDE'
                  ? getFormattedRoleTitle('TESOUREIRO_SEDE', inferGenderByName(currentUser.name))
                  : getFormattedRoleTitle('TESOUREIRO_CONGREGACAO', inferGenderByName(currentUser.name));

  return (
    <aside className="hidden md:flex w-72 shrink-0 border-r border-slate-800 bg-slate-900 text-slate-100 p-5 flex-col justify-between min-h-[calc(100vh-73px)] transition-colors duration-200">
      <div className="space-y-6">
        {/* Logged in Badge */}
        <div className="rounded-xl bg-slate-800/40 border border-slate-800 p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white font-bold text-sm">
              {currentUser.name.charAt(0)}
            </div>
            <div className="min-w-0">
              <h3 className="text-xs font-bold text-white truncate" title={currentUser.name}>
                {currentUser.name}
              </h3>
              <p className="text-[10px] text-slate-400 truncate" title={currentUser.email}>
                {currentUser.email}
              </p>
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-800 flex items-center justify-between gap-2 text-[11px]">
            <span className="text-slate-400 font-medium shrink-0">Privilégio:</span>
            <span className="inline-flex items-center gap-1 font-bold text-indigo-400 bg-indigo-500/10 px-2.5 py-0.5 rounded border border-indigo-500/20 truncate">
              <ShieldCheck className="h-3 w-3 shrink-0" />
              <span className="truncate">{roleBadgeLabel}</span>
            </span>
          </div>

          {onChangePasswordClick && (
            <button
              onClick={onChangePasswordClick}
              className="w-full mt-3 py-1.5 px-3 bg-slate-800 hover:bg-slate-750 text-indigo-300 hover:text-indigo-200 border border-slate-700/60 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              id="sidebar-change-password-btn"
            >
              Alterar minha senha
            </button>
          )}
        </div>

        {/* Menu Navigation */}
        <nav className="space-y-1">
          <span className="px-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-2">
            Módulos Financeiros
          </span>
          {menuItems.map((item) => {
            const IconComponent = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                id={`sidebar-tab-${item.id}`}
                onClick={() => setActiveTab(item.id)}
                className={`w-full group flex items-center justify-between p-2.5 rounded-lg transition-all duration-150 text-left cursor-pointer ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-sm font-semibold'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`p-1.5 rounded-md transition-colors ${
                      isActive
                        ? 'bg-indigo-700 text-white'
                        : 'bg-slate-800 text-slate-400 group-hover:bg-slate-700 group-hover:text-slate-200'
                    }`}
                  >
                    <IconComponent className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs leading-none font-bold truncate">{item.label}</p>
                    <p
                      className={`text-[9px] leading-tight mt-0.5 truncate ${
                        isActive ? 'text-indigo-200/85' : 'text-slate-400'
                      }`}
                    >
                      {item.description}
                    </p>
                  </div>
                </div>
                {isActive && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-indigo-200" />}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Corporate Footprint */}
      <div className="pt-4 border-t border-slate-800 text-[10px] text-slate-500 text-center">
        <p className="font-semibold text-slate-400">
          ERP {CONFIG_INSTITUCIONAL.nomeFantasia} {CONFIG_INSTITUCIONAL.erpVersionLabel}
        </p>
        <p className="mt-0.5">{CONFIG_INSTITUCIONAL.ministerio}</p>
      </div>
    </aside>
  );
}
