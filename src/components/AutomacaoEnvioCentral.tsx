import React, { useState } from 'react';
import { User, Filial } from '../types';
import { Mail, Send, CheckCircle2, Clock } from 'lucide-react';

interface AutomacaoEnvioCentralProps {
  currentUser: User;
  currentFilial: Filial;
  addAuditLog: (desc: string) => void;
  reportType: string;
  selectedFilial: string;
}

export default function AutomacaoEnvioCentral({
  currentUser,
  currentFilial,
  addAuditLog,
  reportType,
  selectedFilial
}: AutomacaoEnvioCentralProps) {
  const [destinoEmail, setDestinoEmail] = useState('tesourariageral@adbraspb.org.br');
  const [enviando, setEnviando] = useState(false);
  const [enviadoOk, setEnviadoOk] = useState<string | null>(null);

  const handleDispatch = () => {
    setEnviando(true);
    setEnviadoOk(null);
    setTimeout(() => {
      addAuditLog(
        `[AUTOMAÇÃO CENTRAL] Despachou relatório (${reportType}) da unidade ${selectedFilial || currentFilial.id} para ${destinoEmail} por ${currentUser.name}`
      );
      setEnviando(false);
      setEnviadoOk(`Pacote ${reportType} protocolado e enfileirado para ${destinoEmail}.`);
    }, 350);
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400">
            <Mail className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-xs font-black text-slate-900 dark:text-white">
              Protocolo e Envio Automático para Central (Sede)
            </h4>
            <p className="text-[11px] text-slate-500">
              Relatório selecionado: <strong className="uppercase">{reportType}</strong>
            </p>
          </div>
        </div>
        <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center gap-1">
          <Clock className="h-3 w-3" /> Canal Auditado
        </span>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="email"
          value={destinoEmail}
          onChange={e => setDestinoEmail(e.target.value)}
          className="flex-1 px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
          placeholder="E-mail institucional da Tesouraria Geral"
        />
        <button
          type="button"
          onClick={handleDispatch}
          disabled={enviando || !destinoEmail.trim()}
          className="px-4 py-2 text-xs font-bold bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl flex items-center justify-center gap-1.5"
        >
          <Send className="h-3.5 w-3.5" />
          {enviando ? 'Protocolando...' : 'Protocolar Envio'}
        </button>
      </div>

      {enviadoOk && (
        <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{enviadoOk}</span>
        </div>
      )}
    </div>
  );
}
