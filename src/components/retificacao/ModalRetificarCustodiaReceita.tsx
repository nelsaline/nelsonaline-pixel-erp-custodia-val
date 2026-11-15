import React, { useState, useEffect } from 'react';
import { Receita, MeioFinanceiro } from '../../types';
import { databaseService } from '../../lib/databaseService';
import { X, ShieldCheck } from 'lucide-react';

interface ModalRetificarCustodiaReceitaProps {
  lancamento: Receita | null;
  onClose: () => void;
  onSuccess: () => void;
}

export const ModalRetificarCustodiaReceita: React.FC<ModalRetificarCustodiaReceitaProps> = ({
  lancamento,
  onClose,
  onSuccess
}) => {
  const [valorDinheiro, setValorDinheiro] = useState(0);
  const [valorPix, setValorPix] = useState(0);
  const [motivo, setMotivo] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (lancamento) {
      const total = Math.abs(lancamento.valor || 0);
      if (lancamento.composicao) {
        setValorDinheiro(Number(lancamento.composicao.valorDinheiro || 0));
        setValorPix(Number(lancamento.composicao.valorPix || 0));
      } else if (lancamento.meioFinanceiro === 'CONTA_BANCARIA') {
        setValorDinheiro(0);
        setValorPix(total);
      } else {
        setValorDinheiro(total);
        setValorPix(0);
      }
      setMotivo('');
      setError(null);
    }
  }, [lancamento]);

  if (!lancamento) return null;

  const totalOriginal = Math.abs(lancamento.valor || 0);
  const somaAtual = Number((valorDinheiro + valorPix).toFixed(2));
  const diferenca = Number((totalOriginal - somaAtual).toFixed(2));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (Math.abs(diferenca) > 0.01) {
      setError('A soma de Caixa Físico + Banco/PIX deve ser exatamente igual ao valor total da receita.');
      return;
    }
    if (!motivo.trim()) {
      setError('Informe a justificativa para a reclassificação da custódia.');
      return;
    }

    const novoMeio: MeioFinanceiro =
      valorDinheiro > 0 && valorPix > 0
        ? 'MISTO'
        : valorPix > 0
          ? 'CONTA_BANCARIA'
          : 'CAIXA_FISICO';

    const formaFinal =
      novoMeio === 'MISTO'
        ? 'Misto (Dinheiro + PIX)'
        : novoMeio === 'CONTA_BANCARIA'
          ? 'PIX'
          : 'Dinheiro';

    setSaving(true);
    setError(null);
    try {
      await databaseService.updateReceita(lancamento.id, {
        meioFinanceiro: novoMeio,
        formaPagamento: formaFinal,
        composicao: {
          valorDinheiro,
          valorPix
        }
      });
      await databaseService.addAuditoriaLog({
        usuario: 'Tesouraria',
        role: 'TESOUREIRO',
        data: new Date().toISOString().split('T')[0],
        hora: new Date().toLocaleTimeString('pt-BR'),
        ip: '127.0.0.1',
        filial_id: lancamento.filialId,
        acao: `[RETIFICAÇÃO CUSTÓDIA RECEITA] ${lancamento.id} • Dinheiro R$ ${valorDinheiro.toFixed(2)} / PIX R$ ${valorPix.toFixed(2)} | Motivo: ${motivo.trim()}`
      });
      onSuccess();
    } catch (err: any) {
      setError(err?.message || 'Erro ao reclassificar custódia.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-indigo-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-indigo-300" />
            <h3 className="text-sm font-bold">Reclassificar Custódia da Receita</h3>
          </div>
          <button type="button" onClick={onClose} className="text-indigo-200 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <div className="text-slate-500">{lancamento.descricao}</div>
            <div className="text-sm font-black text-slate-900 dark:text-white mt-0.5">
              Total Preservado: R$ {totalOriginal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Caixa Físico (R$)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={valorDinheiro}
                onChange={e => setValorDinheiro(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-lg text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Banco / PIX (R$)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={valorPix}
                onChange={e => setValorPix(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-lg text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className={`text-[11px] font-bold ${Math.abs(diferenca) <= 0.01 ? 'text-emerald-600' : 'text-rose-600'}`}>
            {Math.abs(diferenca) <= 0.01
              ? 'Composição fechada em 100% do valor original.'
              : `Diferença remanescente: R$ ${diferenca.toFixed(2)}`}
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Justificativa *</label>
            <textarea
              rows={2}
              value={motivo}
              onChange={e => setMotivo(e.target.value)}
              placeholder="Ex: Ajuste de conferência entre envelope físico e extrato bancário PIX"
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-lg text-slate-900 dark:text-white resize-none"
              required
            />
          </div>

          {error && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-medium">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button type="button" onClick={onClose} className="px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100 rounded-lg">
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || Math.abs(diferenca) > 0.01}
              className="px-4 py-2 font-bold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg"
            >
              {saving ? 'Salvando...' : 'Salvar Reclassificação'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ModalRetificarCustodiaReceita;
