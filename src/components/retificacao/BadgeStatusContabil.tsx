import React from 'react';

interface BadgeStatusContabilProps {
  status?: string;
}

export const BadgeStatusContabil: React.FC<BadgeStatusContabilProps> = ({ status }) => {
  if (!status || status === 'ATIVO') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
        Ativo
      </span>
    );
  }
  if (status === 'RETIFICADO') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700 border border-slate-300 line-through">
        Retificado (L1)
      </span>
    );
  }
  if (status === 'ESTORNO' || status === 'ESTORNO_COMPENSATORIO') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
        Estorno (E1)
      </span>
    );
  }
  if (status === 'RETIFICADORA') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
        Retificadora (L2)
      </span>
    );
  }
  if (status === 'RETIFICACAO_SOLICITADA') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
        Em Análise Sede
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
      {status}
    </span>
  );
};

export default BadgeStatusContabil;
