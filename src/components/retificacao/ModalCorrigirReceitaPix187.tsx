import React, { useState } from 'react';
import { databaseService } from '../../lib/databaseService';
import { ShieldCheck, X, Check } from 'lucide-react';

interface ModalCorrigirReceitaPix187Props {
  receitaId: string;
  movimentacaoId: string;
  onClose: () => void;
  onSuccess: () => void | Promise<void>;
}

export const ModalCorrigirReceitaPix187: React.FC<ModalCorrigirReceitaPix187Props> = ({
  receitaId,
  movimentacaoId,
  onClose,
  onSuccess
}) => {
  const [executing, setExecuting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleExecute = async () => {
    setExecuting(true);
    setError(null);
    try {
      await databaseService.updateReceita(receitaId, {
        meioFinanceiro: 'CONTA_BANCARIA',
        formaPagamento: 'PIX'
      });
      await databaseService.cancelarMovimentacaoCustodia(
        movimentacaoId,
        'Reclassificação direta da receita REC-080 para custódia Banco/PIX.',
        'Tesouraria Geral Sede',
        'TESOUREIRO'
      );
      await onSuccess();
    } catch (err: any) {
      setError(err?.message || 'Erro ao executar saneamento REC-080.');
    } finally {
      setExecuting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-amber-400" />
            <h3 className="text-sm font-bold">Saneamento Contábil REC-080</h3>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs text-slate-600 dark:text-slate-300">
          <p>
            Esta rotina reconcilia a receita <code className="font-mono text-slate-800 dark:text-slate-100">{receitaId}</code> para custódia <strong>CONTA_BANCARIA (PIX)</strong> e cancela a transferência compensatória <code className="font-mono">{movimentacaoId}</code> com registro em auditoria.
          </p>

          {error && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-medium">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button type="button" onClick={onClose} className="px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100 rounded-lg">
              Fechar
            </button>
            <button
              type="button"
              onClick={handleExecute}
              disabled={executing}
              className="px-4 py-2 font-bold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg flex items-center gap-1.5"
            >
              <Check className="h-3.5 w-3.5" />
              {executing ? 'Executando...' : 'Aplicar Saneamento'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ModalCorrigirReceitaPix187;
