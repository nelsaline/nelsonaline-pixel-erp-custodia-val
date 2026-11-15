import React, { useState, useEffect } from 'react';
import { User, Receita, Despesa, MeioFinanceiro } from '../../types';
import { databaseService } from '../../lib/databaseService';
import { X, RotateCcw, Send } from 'lucide-react';

interface ModalSolicitarRetificacaoProps {
  lancamento: Receita | Despesa | null;
  tipo: 'RECEITA' | 'DESPESA';
  currentUser: User;
  onClose: () => void;
  onSuccess: () => void;
}

export const ModalSolicitarRetificacao: React.FC<ModalSolicitarRetificacaoProps> = ({
  lancamento,
  tipo,
  currentUser,
  onClose,
  onSuccess
}) => {
  const [valorProposto, setValorProposto] = useState('');
  const [dataCompetencia, setDataCompetencia] = useState('');
  const [categoria, setCategoria] = useState('');
  const [descricao, setDescricao] = useState('');
  const [meioFinanceiro, setMeioFinanceiro] = useState<MeioFinanceiro>('CAIXA_FISICO');
  const [motivoErro, setMotivoErro] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (lancamento) {
      setValorProposto(String(Math.abs(lancamento.valor || 0)));
      setDataCompetencia(lancamento.data || '');
      setCategoria(lancamento.categoria || '');
      setDescricao(lancamento.descricao || '');
      setMeioFinanceiro((lancamento.meioFinanceiro as MeioFinanceiro) || 'CAIXA_FISICO');
      setMotivoErro('');
      setError(null);
    }
  }, [lancamento]);

  if (!lancamento) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const valorNum = Number(valorProposto);
    if (!Number.isFinite(valorNum) || valorNum <= 0) {
      setError('Informe um valor proposto válido maior que zero.');
      return;
    }
    if (!motivoErro.trim()) {
      setError('Informe a justificativa técnica para a retificação.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await databaseService.addSolicitacaoRetificacao(
        {
          tipoLancamento: tipo,
          lancamentoOriginalId: lancamento.id,
          filialId: lancamento.filialId,
          status: 'PENDENTE',
          motivoErro: motivoErro.trim(),
          solicitanteId: currentUser.id,
          solicitanteNome: currentUser.name,
          solicitanteCargo: currentUser.role,
          dataSolicitacao: new Date().toISOString(),
          dadosPropostos: {
            valorTotal: valorNum,
            valor: valorNum,
            dataCompetencia,
            data: dataCompetencia,
            categoria: categoria.trim(),
            descricao: descricao.trim(),
            meioFinanceiro
          }
        },
        currentUser
      );
      onSuccess();
    } catch (err: any) {
      setError(err?.message || 'Não foi possível registrar a solicitação de retificação.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <RotateCcw className="h-4 w-4 text-amber-400" />
            <h3 className="text-sm font-bold">Solicitar Retificação ({tipo})</h3>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex justify-between">
            <span className="text-slate-500">Original ({lancamento.id}):</span>
            <strong className="text-slate-800 dark:text-slate-100">
              R$ {Math.abs(lancamento.valor).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} • {lancamento.data}
            </strong>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Novo Valor (R$)</label>
              <input
                type="number"
                step="0.01"
                value={valorProposto}
                onChange={e => setValorProposto(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-lg text-slate-900 dark:text-white"
                required
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Nova Data</label>
              <input
                type="date"
                value={dataCompetencia}
                onChange={e => setDataCompetencia(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-lg text-slate-900 dark:text-white"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Categoria</label>
              <input
                type="text"
                value={categoria}
                onChange={e => setCategoria(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-lg text-slate-900 dark:text-white"
                required
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Custódia</label>
              <select
                value={meioFinanceiro}
                onChange={e => setMeioFinanceiro(e.target.value as MeioFinanceiro)}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-lg text-slate-900 dark:text-white"
              >
                <option value="CAIXA_FISICO">Caixa Físico</option>
                <option value="CONTA_BANCARIA">Banco / PIX</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Descrição Retificada</label>
            <input
              type="text"
              value={descricao}
              onChange={e => setDescricao(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-lg text-slate-900 dark:text-white"
              required
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Motivo Formal do Ajuste *</label>
            <textarea
              rows={3}
              value={motivoErro}
              onChange={e => setMotivoErro(e.target.value)}
              placeholder="Descreva o erro material identificado e o motivo contábil da solicitação..."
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
              disabled={submitting}
              className="px-4 py-2 font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-lg flex items-center gap-1.5 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {submitting ? 'Enviando...' : 'Enviar para Homologação Sede'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ModalSolicitarRetificacao;
