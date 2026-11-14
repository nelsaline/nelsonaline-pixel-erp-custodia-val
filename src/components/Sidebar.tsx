import React from "react";
import { User } from "../types";
import { 
  LayoutDashboard, Sparkles, Coins, PiggyBank, Receipt, CalendarClock, 
  Users, Package, ClipboardCheck, FileSpreadsheet, RefreshCw, TrendingUp, 
  Target, BrainCircuit, History, Shield, Settings, Database, Smartphone, KeyRound,
  ChevronRight
} from "lucide-react";

import { canAccessTab } from "../lib/permissions";

export type TabId = 
  | "dashboard" 
  | "tesouraria-facil"
  | "caixas"
  | "receitas" 
  | "despesas" 
  | "contas-pagar" 
  | "dizimistas" 
  | "patrimonio"
  | "prestacoes" 
  | "relatorios" 
  | "conciliacao"
  | "fluxo-projetado"
  | "orcamento"
  | "projecao-ia"
  | "auditoria" 
  | "usuarios"
  | "configuracoes"
  | "supabase"
  | "pwa";

interface SidebarProps {
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
  currentUser: User;
  onChangePasswordClick: () => void;
}

export default function Sidebar({ activeTab, setActiveTab, currentUser, onChangePasswordClick }: SidebarProps) {
  const menuItems: { id: TabId; label: string; sublabel?: string; icon: any; section: string; adminOnly?: boolean }[] = [
    { 
      id: "tesouraria-facil", 
      label: "Tesouraria Fácil", 
      sublabel: "Painel diário e central de pendências ...",
      icon: Sparkles, 
      section: "Módulos Financeiros" 
    },
    { id: "dashboard", label: "Painel Geral", icon: LayoutDashboard, section: "Módulos Financeiros" },
    { id: "receitas", label: "Receitas & Dízimos", icon: PiggyBank, section: "Lançamentos" },
    { id: "despesas", label: "Despesas & Contas", icon: Receipt, section: "Lançamentos" },
    { id: "caixas", label: "Caixa Físico", icon: Coins, section: "Lançamentos" },
    { id: "dizimistas", label: "Membros / Dizimistas", icon: Users, section: "Cadastros" },
    { id: "patrimonio", label: "Patrimônio", icon: Package, section: "Cadastros" },
    { id: "prestacoes", label: "Prestação de Contas", icon: ClipboardCheck, section: "Fechamento" },
    { id: "relatorios", label: "Relatórios & Balancete", icon: FileSpreadsheet, section: "Fechamento" },
    { id: "conciliacao", label: "Conciliação Bancária", icon: RefreshCw, section: "Avançado" },
    { id: "fluxo-projetado", label: "Fluxo Projetado", icon: TrendingUp, section: "Avançado" },
    { id: "orcamento", label: "Orçamento Anual", icon: Target, section: "Avançado" },
    { id: "projecao-ia", label: "Projeção Preditiva IA", icon: BrainCircuit, section: "Avançado" },
    { id: "usuarios", label: "Usuários & Permissões", icon: Shield, section: "Governança", adminOnly: true },
    { id: "auditoria", label: "Auditoria de Ações", icon: History, section: "Governança", adminOnly: true },
    { id: "configuracoes", label: "Configurações", icon: Settings, section: "Governança", adminOnly: true },
    { id: "supabase", label: "Banco Supabase SSOT", icon: Database, section: "Governança", adminOnly: true },
    { id: "pwa", label: "Modo Offline PWA", icon: Smartphone, section: "Governança" }
  ];

  const filteredItems = menuItems.filter(item => canAccessTab(currentUser, item.id));

  const roleLabel =
    currentUser.role === 'TESOUREIRO'
      ? currentUser.filialId === 'SEDE'
        ? 'Tesouraria da Sede'
        : 'Tesoureira da Congregação'
      : currentUser.role === 'SEGUNDO_TESOUREIRO'
        ? currentUser.filialId === 'SEDE'
          ? '2º Tesoureiro da Sede (Substituto)'
          : '2º Tesoureiro da Congregação'
        : currentUser.role === 'DIRIGENTE_LOCAL'
          ? 'Dirigente Local'
          : currentUser.role;

  return (
    <aside className="hidden md:flex flex-col w-72 bg-[#0c1427] border-r border-slate-800 p-4 shrink-0 space-y-5 text-white">
      {/* Card Oficial do Perfil do Usuário */}
      <div className="bg-[#121c38] p-4 rounded-2xl border border-blue-900/40 space-y-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-blue-600 text-white flex items-center justify-center font-black text-lg shadow-md shadow-blue-500/20 shrink-0">
            {currentUser.name.charAt(0)}
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="text-xs font-black text-white truncate" title={currentUser.name}>
              {currentUser.name}
            </h4>
            <span className="text-[10px] text-slate-400 block truncate" title={currentUser.email}>
              {currentUser.email}
            </span>
          </div>
        </div>

        {/* Badge Oficial de Privilégio */}
        <div className="bg-[#162347] border border-blue-900/60 rounded-xl px-3 py-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-blue-300">
          <span className="text-slate-400">Privilégio:</span>
          <span className="font-extrabold flex items-center gap-1 text-blue-400">
            <Shield className="h-3 w-3 text-blue-400" />
            {roleLabel}
          </span>
        </div>

        {/* Botão Alterar Senha */}
        <button
          onClick={onChangePasswordClick}
          className="w-full py-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700/60 text-slate-300 hover:text-white text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition"
        >
          <KeyRound className="h-3 w-3" /> Alterar minha senha
        </button>
      </div>

      {/* Rótulo de Seção MÓDULOS FINANCEIROS */}
      <div className="space-y-2">
        <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 px-2 block">
          Módulos Financeiros
        </span>

        {/* Navegação Oficial */}
        <nav className="space-y-1.5">
          {filteredItems.map(item => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between p-3 rounded-2xl transition cursor-pointer text-left ${
                  isActive
                    ? "bg-gradient-to-r from-blue-600 via-indigo-600 to-indigo-700 text-white shadow-lg shadow-blue-600/30 border border-blue-400/30"
                    : "text-slate-400 hover:bg-slate-800/60 hover:text-white"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`p-2 rounded-xl shrink-0 ${isActive ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-400'}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-extrabold text-xs text-white truncate">
                      {item.label}
                    </div>
                    {item.sublabel && (
                      <div className="text-[9px] text-blue-200 truncate mt-0.5">
                        {item.sublabel}
                      </div>
                    )}
                  </div>
                </div>

                <ChevronRight className={`h-4 w-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-600'}`} />
              </button>
            );
          })}
        </nav>
      </div>

      {/* Rodapé Oficial da Sidebar */}
      <div className="mt-auto pt-4 border-t border-slate-800/80 text-[10px] text-slate-500 font-medium text-center">
        AD Brás Paraíba • SSOT v1.4.5
      </div>
    </aside>
  );
}
