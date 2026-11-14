import React from 'react';
import { Database, ShieldCheck, CheckCircle2 } from 'lucide-react';

export default function SupabaseExport() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Database className="h-6 w-6 text-blue-600" />
            Estrutura do Banco Supabase SSOT
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Esquema relacional canônico e regras de segurança Row Level Security (RLS)
          </p>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
          <CheckCircle2 className="h-4 w-4" />
          <span>Banco central conectado: public.usuarios, receitas, despesas, prestacoes_contas</span>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-300">
          As migrações canônicas de segurança garantem a integridade das contas da Sede e de Nova República (FILIAL_10).
        </p>
      </div>
    </div>
  );
}
