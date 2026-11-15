import React, { ReactNode } from 'react';
import * as Sentry from '@sentry/react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';

interface Props {
  children: ReactNode;
}

function ErrorFallback({ error }: { error: any }) {
  const handleReload = () => {
    window.location.reload();
  };

  const handleClearCache = () => {
    try {
      sessionStorage.clear();
      window.location.href = window.location.origin;
    } catch {
      window.location.reload();
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex items-center justify-center p-4 font-sans">
      <div className="max-w-md w-full bg-slate-800 border border-slate-700 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5 text-center">
        <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400 mx-auto">
          <AlertTriangle className="w-8 h-8" />
        </div>

        <div>
          <h2 className="text-lg sm:text-xl font-black text-white">
            Instabilidade Temporária na Interface
          </h2>
          <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
            Ocorreu uma exceção inesperada de renderização. Os seus dados e lançamentos permanecem seguros no banco de dados.
          </p>
        </div>

        {error && (
          <div className="p-3 bg-slate-950/60 border border-slate-700/60 rounded-xl text-left overflow-x-auto">
            <span className="text-[10px] font-mono text-rose-400 block break-words">
              {error.message || String(error)}
            </span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
          <button
            type="button"
            onClick={handleReload}
            className="flex-1 py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black transition flex items-center justify-center gap-2 cursor-pointer shadow-lg"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Recarregar Sistema</span>
          </button>

          <button
            type="button"
            onClick={handleClearCache}
            className="py-3 px-4 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
            title="Recarregar tela inicial limpa"
          >
            <Home className="w-4 h-4" />
            <span>Início</span>
          </button>
        </div>

        <p className="text-[10px] text-slate-500">
          AD Brás Paraíba • ERP de Gestão Financeira e Patrimonial
        </p>
      </div>
    </div>
  );
}

export const ErrorBoundary: React.FC<Props> = ({ children }) => {
  return (
    <Sentry.ErrorBoundary fallback={({ error }) => <ErrorFallback error={error} />}>
      {children}
    </Sentry.ErrorBoundary>
  );
};

export default ErrorBoundary;
