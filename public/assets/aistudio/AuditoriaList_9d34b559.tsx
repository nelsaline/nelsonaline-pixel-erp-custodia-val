import React, { useState } from 'react';
import { AuditoriaLog } from '../types';
import { Search, History, Shield, Calendar, Terminal } from 'lucide-react';

interface AuditoriaListProps {
  logs: AuditoriaLog[];
}

export default function AuditoriaList({ logs }: AuditoriaListProps) {
  const [searchTerm, setSearchTerm] = useState('');

  const filteredLogs = logs.filter(log => {
    return log.acao.toLowerCase().includes(searchTerm.toLowerCase()) || 
           log.usuario.toLowerCase().includes(searchTerm.toLowerCase()) ||
           log.ip.includes(searchTerm);
  }).sort((a, b) => {
    // Show newest first
    const dateA = new Date(`${a.data}T${a.hora}`);
    const dateB = new Date(`${b.data}T${b.hora}`);
    return dateB.getTime() - dateA.getTime();
  });

  return (
    <div className="space-y-6" id="auditoria-module-container">
      {/* Title */}
      <div>
        <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
          <History className="text-emerald-600 h-5 w-5" />
          Rastro de Auditoria & Conformidade Fiscal
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Logs de segurança imutáveis rastreando todas as criações, edições, baixas e aprovações financeiras com IP e carimbo de data/hora.
        </p>
      </div>

      {/* Info Warning */}
      <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 flex items-start gap-2.5">
        <Shield className="h-4.5 w-4.5 text-emerald-600 mt-0.5 shrink-0" />
        <div>
          <p className="font-bold text-slate-700 dark:text-slate-200">Rastreabilidade Tributária Exigida pela RFB</p>
          <p className="mt-0.5">As movimentações de templos religiosos gozam de imunidade fiscal, mas devem apresentar contabilidade idônea. Qualquer alteração ou inclusão no Livro de Caixa Central é carimbada com o perfil do tesoureiro responsável.</p>
        </div>
      </div>

      {/* Search Input Filter */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm">
        <div className="relative">
          <Search className="absolute left-3 top-3.5 h-4.5 w-4.5 text-slate-400" />
          <input
            id="search-auditoria"
            type="text"
            placeholder="Filtrar logs de auditoria por ação, usuário ou IP..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent pl-9.5 pr-3 py-3 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
      </div>

      {/* Terminal logs style */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-200 shadow-xl overflow-hidden font-mono text-[11px] leading-relaxed">
        {/* Terminal Header */}
        <div className="bg-slate-900 px-4 py-2 flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-rose-500" />
            <span className="h-3 w-3 rounded-full bg-amber-500" />
            <span className="h-3 w-3 rounded-full bg-emerald-500" />
            <span className="text-xs text-slate-400 ml-2 font-semibold flex items-center gap-1">
              <Terminal className="h-3.5 w-3.5" /> SECURE_AUDIT_LOGS_v1.4.3
            </span>
          </div>
          <span className="text-[10px] text-slate-500 font-bold">STATUS: PROTECTED_RLS</span>
        </div>

        {/* Logs Stream */}
        <div className="p-4 space-y-2.5 max-h-[450px] overflow-y-auto divide-y divide-slate-900/60 pr-1">
          {filteredLogs.length > 0 ? (
            filteredLogs.map((log) => (
              <div key={log.id} className="pt-2.5 first:pt-0 flex flex-col md:flex-row md:items-start gap-2 text-slate-300">
                {/* Timestamp & IP */}
                <span className="text-emerald-500 select-none font-bold whitespace-nowrap shrink-0">
                  [{log.data} {log.hora}]
                </span>
                
                {/* IP indicator */}
                <span className="text-blue-400 select-none font-semibold shrink-0">
                  (IP: {log.ip})
                </span>

                {/* Log message */}
                <div className="flex-1">
                  <span className="text-amber-400 font-bold">
                    {log.usuario} ({log.role}):
                  </span>
                  <span className="text-slate-200 ml-1.5">
                    {log.acao}
                  </span>
                </div>
              </div>
            ))
          ) : (
            <p className="text-slate-500 italic text-center py-4">Nenhum evento registrado com o termo buscado.</p>
          )}
        </div>
      </div>
    </div>
  );
}
