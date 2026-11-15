import React, { useState } from 'react';
import { Filial, User, TransferenciaEmergencialSede, MeioFinanceiro } from '../types';
import { isSedeTreasuryUser } from '../lib/permissions';
import { listFiliais } from '../mockData';
import { X, AlertTriangle, CheckCircle2, Send } from 'lucide-react';

interface ModalTransferenciaEmergencialProps {
  isOpen: boolean;
  onClose: () => void;
  currentFilial: Filial;
  currentUser: User;
  balancoSegregado: { caixaSaldo: number; bancoSaldo: number };
  transferencias: TransferenciaEmergencialSede[];
  onDeterminarTransferencia: (dados: {
    filialId: string;
    valor: number;
    finalidade: string;
    instrucoesSede?: string;
  }) => Promise<void>;
  onExecutarTransferencia?: (
    id: string,
    params: { origem: MeioFinanceiro; saldoDisponivel: number; comprovanteFile?: File }
  ) => Promise<void>;
  onConfirmarRecebimento?: (id: string, parecer: string) => Promise<void>;
}

export default function ModalTransferenciaEmergencial({
  isOpen,
  onClose,
  currentFilial,
  currentUser,
  balancoSegregado,
  transferencias,
  onDeterminarTransferencia,
  onExecutarTransferencia,
  onConfirmarRecebimento
}: ModalTransferenciaEmergencialProps) {
  const isSede = isSedeTreasuryUser(currentUser);
  const [targetFilialId, setTargetFilialId] = useState(
    currentFilial.id !== 'SEDE' ? currentFilial.id : (listFiliais.find(f => f.id !== 'SEDE')?.id || 'FILIAL_01')
  );
  const [valor, setValor] = useState('');
  const [finalidade, setFinalidade] = useState('');
  const [instrucoesSede, setInstrucoesSede] = useState('');
  const [origemExec, setOrigemExec] = useState<MeioFinanceiro>('CONTA_BANCARIA');
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleEmitir = async (e: React.FormEvent) => {
    e.preventDefault();
    const vNum = Number(valor);
    if (!Number.isFinite(vNum) || vNum <= 0 || !finalidade.trim()) {
      setError('Preencha valor e finalidade válidos.');
      return;
    }
    setLoadingId('NEW');
    setError(null);
    try {
      await onDeterminarTransferencia({
        filialId: targetFilialId,
        valor: vNum,
        finalidade: finalidade.trim(),
        instrucoesSede: instrucoesSede.trim() || undefined
      });
      setValor('');
      setFinalidade('');
      setInstrucoesSede('');
    } catch (err: any) {
      setError(err?.message || 'Erro ao emitir transferência emergencial.');
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-400" />
            <div>
              <h3 className="text-sm font-black">Transferência Emergencial & Ordem da Sede</h3>
              <p className="text-[11px] text-slate-300">Fluxo extraordinário entre Congregações e Sede</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white p-1">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 text-xs">
          {isSede && (
            <form onSubmit={handleEmitir} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="font-bold text-slate-800 dark:text-slate-200">Emitir Ordem de Transferência (Sede)</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={targetFilialId}
                  onChange={e => setTargetFilialId(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                >
                  {listFiliais.filter(f => f.id !== 'SEDE').map(f => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.01"
                  value={valor}
                  onChange={e => setValor(e.target.value)}
                  placeholder="Valor (R$)"
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                  required
                />
              </div>
              <input
                type="text"
                value={finalidade}
                onChange={e => setFinalidade(e.target.value)}
                placeholder="Finalidade / Emergência autorizada"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                required
              />
              <input
                type="text"
                value={instrucoesSede}
                onChange={e => setInstrucoesSede(e.target.value)}
                placeholder="Instruções bancárias / observações (Opcional)"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={loadingId === 'NEW'}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold flex items-center gap-1.5"
                >
                  <Send className="h-3.5 w-3.5" />
                  {loadingId === 'NEW' ? 'Emitindo...' : 'Emitir Ordem'}
                </button>
              </div>
            </form>
          )}

          {error && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium">
              {error}
            </div>
          )}

          <div className="space-y-2.5">
            <div className="font-bold text-slate-700 dark:text-slate-300">Ordens Registradas ({transferencias.length})</div>
            {transferencias.length === 0 ? (
              <p className="text-slate-400 text-center py-4">Nenhuma ordem emergencial registrada.</p>
            ) : (
              transferencias.map(tf => (
                <div key={tf.id} className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="font-black text-slate-900 dark:text-white">
                      {tf.filialOrigemId} • R$ {Number(tf.valor || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800">
                      {tf.status}
                    </span>
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">{tf.finalidade || tf.motivo}</div>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {onExecutarTransferencia && tf.status !== 'EXECUTADA' && tf.status !== 'CONFIRMADA_SEDE' && (
                      <>
                        <select
                          value={origemExec}
                          onChange={e => setOrigemExec(e.target.value as MeioFinanceiro)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-[11px]"
                        >
                          <option value="CONTA_BANCARIA">Banco / PIX</option>
                          <option value="CAIXA_FISICO">Caixa Físico</option>
                        </select>
                        <button
                          type="button"
                          onClick={async () => {
                            setLoadingId(tf.id);
                            try {
                              const saldoDisp =
                                origemExec === 'CAIXA_FISICO'
                                  ? balancoSegregado.caixaSaldo
                                  : balancoSegregado.bancoSaldo;
                              await onExecutarTransferencia(tf.id, {
                                origem: origemExec,
                                saldoDisponivel: saldoDisp
                              });
                            } finally {
                              setLoadingId(null);
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold"
                        >
                          Executar Remessa
                        </button>
                      </>
                    )}
                    {onConfirmarRecebimento && isSede && tf.status === 'EXECUTADA' && (
                      <button
                        type="button"
                        onClick={async () => {
                          setLoadingId(tf.id);
                          try {
                            await onConfirmarRecebimento(tf.id, 'Crédito conferido e baixado na Sede.');
                          } finally {
                            setLoadingId(null);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold flex items-center gap-1"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Confirmar Recebimento
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
