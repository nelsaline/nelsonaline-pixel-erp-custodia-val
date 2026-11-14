import React from 'react';
import { AuditoriaLog } from '../types';
import { History, ShieldAlert } from 'lucide-react';

interface AuditoriaListProps {
  logs: AuditoriaLog[];
}

export default function AuditoriaList({ logs }: AuditoriaListProps) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <History className="h-6 w-6 text-indigo-500" />
            Trilha de Auditoria & Governança
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Registro imutável de eventos, acessos e operações no sistema
          </p>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
            <thead className="bg-slate-100 dark:bg-slate-800 text-slate-500 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-3">Data/Hora</th>
                <th className="p-3">Usuário</th>
                <th className="p-3">Perfil</th>
                <th className="p-3">IP</th>
                <th className="p-3">Ação Registrada</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono text-[11px]">
              {logs.map(log => (
                <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-850/50">
                  <td className="p-3 whitespace-nowrap text-slate-500">{log.data} {log.hora}</td>
                  <td className="p-3 font-bold text-slate-900 dark:text-white">{log.usuario}</td>
                  <td className="p-3">{log.role}</td>
                  <td className="p-3 text-slate-400">{log.ip}</td>
                  <td className="p-3 text-slate-700 dark:text-slate-300">{log.acao}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
