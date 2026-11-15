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
  Sparkles
} from 'lucide-react';
import { User } from '../types';
import { CONFIG_INSTITUCIONAL } from '../config/institucional';
import { can, Permission } from '../lib/permissions';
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

export default function Sidebar({ activeTab, setActiveTab, currentUser, onChangePasswordClick }: SidebarProps) {
  
  const isTechnicalAdmin = currentUser.role === 'ADMIN_TI';
  const isLocalChurchProfile = (currentUser.role === 'TESOUREIRO' || currentUser.role === 'DIRIGENTE_LOCAL') && currentUser.filialId !== 'SEDE';

  const menuItems = [
    { 
      id: 'tesouraria-facil' as TabId, 
      label: currentUser.filialId === 'SEDE' ? 'Tesouraria da Sede' : 'Tesouraria Fácil', 
      icon: Sparkles,
      description: currentUser.filialId === 'SEDE' ? 'Painel diário e lançamentos da igreja sede' : 'Painel diário e central de pendências da congregação',
      permission: Permission.REVENUE_VIEW
    },
    { 
      id: 'dashboard' as TabId, 
      label: (currentUser.filialId === 'SEDE' || currentUser.role === 'ADMIN' || currentUser.role === 'PASTOR') ? 'Gestão do Campo' : 'Visão Geral', 
      icon: LayoutDashboard,
      description: (currentUser.filialId === 'SEDE' || currentUser.role === 'ADMIN' || currentUser.role === 'PASTOR') ? 'Painel executivo e consolidação das congregações' : 'Painel executivo financeiro',
      permission: Permission.BANK_VIEW
    },
    { 
      id: 'caixas' as TabId, 
      label: 'Controle de Caixa Físico', 
      icon: Coins,
      description: 'Abertura, fechamento e sangria de caixas',
      permission: Permission.CASH_OPEN
    },
    { 
      id: 'receitas' as TabId, 
      label: 'Lançar Receitas', 
      icon: PiggyBank,
      description: 'Dízimos, ofertas e doações',
      permission: Permission.REVENUE_VIEW
    },
    { 
      id: 'dizimistas' as TabId, 
      label: 'Controle de Dizimistas', 
      icon: Users,
      description: 'Cadastro e históricos individuais',
      permission: Permission.REVENUE_VIEW
    },
    { 
      id: 'despesas' as TabId, 
      label: 'Lançar Despesas', 
      icon: Receipt,
      description: 'Pagamentos, compras e insumos',
      permission: Permission.EXPENSE_VIEW
    },
    {
      id: 'retificacoes' as TabId,
      label: 'Homologações & Retificações',
      icon: ShieldCheck,
      description: 'Cockpit de homologação financeira da Sede',
      permission: Permission.REPORT_VIEW_LOCAL
    },
    { 
      id: 'contas-pagar' as TabId, 
      label: 'Contas a Pagar', 
      icon: CalendarClock,
      description: 'Alertas e contas recorrentes',
      permission: Permission.EXPENSE_VIEW
    },
    { 
      id: 'patrimonio' as TabId, 
      label: 'Patrimônio Essencial', 
      icon: Package,
      description: 'MVP de controle patrimonial',
      permission: Permission.PATRIMONY_VIEW
    },
    { 
      id: 'prestacoes' as TabId, 
      label: (currentUser.role === 'ADMIN' || currentUser.role === 'PASTOR' || (currentUser.role === 'TESOUREIRO' && currentUser.filialId === 'SEDE')) ? 'Aprovar Prestações' : 'Prestação Mensal', 
      icon: ClipboardCheck,
      description: (currentUser.role === 'ADMIN' || currentUser.role === 'PASTOR' || (currentUser.role === 'TESOUREIRO' && currentUser.filialId === 'SEDE')) ? 'Análise de envios das filiais' : 'Enviar contas para aprovação',
      permission: Permission.REPORT_VIEW_LOCAL
    },
    { 
      id: 'relatorios' as TabId, 
      label: 'Relatórios & Exportar', 
      icon: FileSpreadsheet,
      description: 'Balancete, DRE, CSV, Excel, PDF',
      permission: Permission.REPORT_VIEW_CONSOLIDATED
    },
    { 
      id: 'conciliacao' as TabId, 
      label: 'Conciliação Bancária', 
      icon: RefreshCw,
      description: 'Importação OFX/PDF e reconciliação',
      permission: Permission.BANK_SYNC
    },
    { 
      id: 'fluxo-projetado' as TabId, 
      label: 'Fluxo Caixa Projetado', 
      icon: TrendingUp,
      description: 'Prospecção preditiva de 30/60/90 dias',
      permission: Permission.REPORT_VIEW_CONSOLIDATED
    },
    { 
      id: 'orcamento' as TabId, 
      label: 'Orçamento Anual', 
      icon: Target,
      description: 'Definição e acompanhamento de limites',
      permission: Permission.REPORT_VIEW_CONSOLIDATED
    },
    { 
      id: 'projecao-ia' as TabId, 
      label: 'Projeção Preditiva IA', 
      icon: BrainCircuit,
      description: 'Previsão orçamentária via Gemini 3.6',
      permission: Permission.REPORT_VIEW_LOCAL
    },
    { 
      id: 'auditoria' as TabId, 
      label: 'Auditoria de Ações', 
      icon: History,
      description: 'Rastreamento de logs e IPs',
      permission: Permission.AUDIT_VIEW
    },
    { 
      id: 'usuarios' as TabId, 
      label: 'Usuários & Convites', 
      icon: Users,
      description: 'Emitir convites e homologar contas',
      permission: Permission.SETTINGS_USERS
    },
    { 
      id: 'configuracoes' as TabId, 
      label: 'Dados da Instituição', 
      icon: Building2,
      description: 'CNPJ, Endereço, Sede e Congregações',
      permission: Permission.SETTINGS_INSTITUICAO
    },
    { 
      id: 'supabase' as TabId, 
      label: 'Supabase & RLS', 
      icon: Database,
      description: 'Estrutura SQL e regras de segurança',
      permission: Permission.SETTINGS_SUPABASE
    },
    { 
      id: 'pwa' as TabId, 
      label: 'Instalar App & Offline', 
      icon: Smartphone,
      description: 'PWA, Offline, Push e Sincronização',
      permission: Permission.SETTINGS_SYSTEM
    },
  ].filter(item => {
    if (!can(currentUser, item.permission)) return false;
    // Administração técnica tem navegação limitada a configuração, auditoria e suporte.
    if (isTechnicalAdmin) return ['auditoria', 'usuarios', 'configuracoes', 'supabase', 'pwa'].includes(item.id);
    // For local church profiles, Tesouraria Fácil is the exclusive operational navigation
    if (isLocalChurchProfile) {
      return item.id === 'tesouraria-facil';
    }
    // Perfil PASTOR (Presidente): visualização restrita às 4 áreas institucionais de governança
    if (currentUser.role === 'PASTOR') {
      return [
        'tesouraria-facil',
        'dashboard',
        'prestacoes',
        'retificacoes',
        'relatorios'
      ].includes(item.id);
    }
    return true;
  });

  return (
    <aside className="hidden md:flex w-72 shrink-0 border-r border-slate-800 bg-slate-900 text-slate-100 p-5 flex flex-col justify-between min-h-[calc(100vh-73px)] transition-colors duration-200">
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
              <p className="text-[10px] text-slate-400 truncate">
                {currentUser.email}
              </p>
            </div>
          </div>
          
          <div className="mt-3 pt-3 border-t border-slate-800 flex items-center justify-between text-[11px]">
            <span className="text-slate-400 font-medium">Privilégio:</span>
            <span className="inline-flex items-center gap-1 font-bold text-indigo-400 bg-indigo-500/10 px-2.5 py-0.5 rounded border border-indigo-500/20">
              <ShieldCheck className="h-3 w-3" />
              {currentUser.role === 'ADMIN_TI' ? 'Administrador Técnico (TI)' : currentUser.role === 'ADMIN_GERAL' ? 'Administrador Geral' : currentUser.role === 'ADMIN' ? 'Administrador (Sede)' : currentUser.role === 'PASTOR' ? getFormattedRoleTitle('PASTOR_PRESIDENTE', inferGenderByName(currentUser.name)) : currentUser.role === 'DIRIGENTE_LOCAL' ? getFormattedRoleTitle('DIRIGENTE_CONGREGACAO', inferGenderByName(currentUser.name)) : (currentUser.filialId === 'SEDE' ? getFormattedRoleTitle('TESOUREIRO_SEDE', inferGenderByName(currentUser.name)) : getFormattedRoleTitle('TESOUREIRO_CONGREGACAO', inferGenderByName(currentUser.name)))}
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
                className={`w-full group flex items-center justify-between p-2.5 rounded-lg transition-all duration-150 text-left ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-sm font-semibold'
                    : 'text-slate-300 hover:bg-slate-850 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`p-1.5 rounded-md transition-colors ${
                    isActive 
                      ? 'bg-indigo-700 text-white' 
                      : 'bg-slate-800 text-slate-400 group-hover:bg-slate-700 group-hover:text-slate-200'
                  }`}>
                    <IconComponent className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs leading-none font-bold truncate">
                      {item.label}
                    </p>
                    <p className={`text-[9px] leading-tight mt-0.5 truncate ${
                      isActive ? 'text-indigo-200/85' : 'text-slate-400'
                    }`}>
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
        <p className="font-semibold text-slate-400">ERP {CONFIG_INSTITUCIONAL.nomeFantasia} {CONFIG_INSTITUCIONAL.erpVersionLabel}</p>
        <p className="mt-0.5">{CONFIG_INSTITUCIONAL.ministerio}</p>
      </div>
    </aside>
  );
}
