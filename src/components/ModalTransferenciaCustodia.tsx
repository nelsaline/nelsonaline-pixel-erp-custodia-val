import React, { useState } from 'react';
import { Filial, User, MovimentacaoCustodia, MeioFinanceiro } from '../types';
import { X, ArrowLeftRight, Trash2 } from 'lucide-react';

interface BalancoSegregadoResumo {
  caixaSaldo: number;
  bancoSaldo: number;
  saldoTotal?: number;
}

interface ModalTransferenciaCustodiaProps {
  isOpen: boolean;
  onClose: () => void;
  currentFilial: Filial;
  currentUser: User;
  balancoSegregado: BalancoSegregadoResumo;
  movimentacoes: MovimentacaoCustodia[];
  onConfirmTransferencia: (dados: {
    tipo: string;
    origem: MeioFinanceiro;
    destino: MeioFinanceiro;
    valor: number;
    data: string;
    finalidade: string;
    observacoes?: string;
    comprovanteFile?: File;
  }) => Promise<void>;
  onCancelTransferencia?: (id: string, motivo: string) => Promise<void>;
}

export default function ModalTransferenciaCustodia({
  isOpen,
  onClose,
  currentFilial,
  balancoSegregado,
  movimentacoes,
  onConfirmTransferencia,
  onCancelTransferencia
}: ModalTransferenciaCustodiaProps) {
  const [direcao, setDirecao] = useState<'DEPOSITO' | 'SAQUE'>('DEPOSITO');
  const [valor, setValor] = useState('');
  const [data, setData] = useState(new Date().toISOString().split('T')[0]);
  const [finalidade, setFinalidade] = useState('Depósito bancário de arrecadação em espécie');
  const [observacoes, setObservacoes] = useState('');
  const [comprovanteFile, setComprovanteFile] = useState<File | undefined>(undefined);
  const [motivoEstornoMap, setMotivoEstornoMap] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const origem: MeioFinanceiro = direcao === 'DEPOSITO' ? 'CAIXA_FISICO' : 'CONTA_BANCARIA';
  const destino: MeioFinanceiro = direcao === 'DEPOSITO' ? 'CONTA_BANCARIA' : 'CAIXA_FISICO';
  const saldoDisponivel = direcao === 'DEPOSITO' ? balancoSegregado.caixaSaldo : balancoSegregado.bancoSaldo;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const vNum = Number(valor);
    if (!Number.isFinite(vNum) || vNum <= 0) {
      setError('Informe um valor válido maior que zero.');
      return;
    }
    if (vNum > saldoDisponivel + 0.01) {
      setError(
        `Saldo insuficiente na custódia de origem (${origem === 'CAIXA_FISICO' ? 'Caixa Físico' : 'Banco/PIX'}: R$ ${saldoDisponivel.toFixed(2)}).`
      );
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onConfirmTransferencia({
        tipo: direcao,
        origem,
        destino,
        valor: vNum,
        data,
        finalidade: finalidade.trim() || 'Remanejamento interno de custódia',
        observacoes: observacoes.trim() || undefined,
        comprovanteFile
      });
      setValor('');
      setObservacoes('');
      setComprovanteFile(undefined);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Erro ao registrar transferência de custódia.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="h-5 w-5 text-blue-400" />
            <div>
              <h3 className="text-sm font-black">Remanejamento Interno de Custódia</h3>
              <p className="text-[11px] text-slate-300">
                {currentFilial.name} • Neutro no resultado econômico (não altera receita/despesa)
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white p-1">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900">
              <div className="text-[10px] font-bold text-amber-700 uppercase">Caixa Físico</div>
              <div className="text-sm font-black text-amber-900 dark:text-amber-200">
                R$ {balancoSegregado.caixaSaldo.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900">
              <div className="text-[10px] font-bold text-blue-700 uppercase">Banco / PIX</div>
              <div className="text-sm font-black text-blue-900 dark:text-blue-200">
                R$ {balancoSegregado.bancoSaldo.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setDirecao('DEPOSITO');
                  setFinalidade('Depósito bancário de arrecadação em espécie');
                }}
                className={`p-2.5 rounded-xl border font-bold ${
                  direcao === 'DEPOSITO'
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                Caixa Físico → Banco
              </button>
              <button
                type="button"
                onClick={() => {
                  setDirecao('SAQUE');
                  setFinalidade('Saque para recomposição de fundo de caixa físico');
                }}
                className={`p-2.5 rounded-xl border font-bold ${
                  direcao === 'SAQUE'
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                Banco → Caixa Físico
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1">Valor (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  value={valor}
                  onChange={e => setValor(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  required
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Data</label>
                <input
                  type="date"
                  value={data}
                  onChange={e => setData(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block font-bold mb-1">Finalidade / Histórico</label>
              <input
                type="text"
                value={finalidade}
                onChange={e => setFinalidade(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                required
              />
            </div>

            <div>
              <label className="block font-bold mb-1">Comprovante (Opcional)</label>
              <input
                type="file"
                accept="image/*,.pdf"
                onChange={e => setComprovanteFile(e.target.files?.[0])}
                className="w-full text-[11px] text-slate-500"
              />
            </div>

            {error && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium">
                {error}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl font-bold text-slate-600 hover:bg-slate-100">
                Fechar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold"
              >
                {saving ? 'Transferindo...' : 'Confirmar Remanejamento'}
              </button>
            </div>
          </form>

          {movimentacoes.length > 0 && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="font-bold text-slate-700 dark:text-slate-300">Movimentações do Período</div>
              {movimentacoes.map(m => (
                <div key={m.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold">{m.origem} → {m.destino}</div>
                    <div className="text-[10px] text-slate-500">{m.data} • {m.descricao} ({m.status || 'ATIVA'})</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-black">R$ {m.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                    {onCancelTransferencia && m.status !== 'CANCELADA' && (
                      <button
                        type="button"
                        onClick={() =>
                          onCancelTransferencia(
                            m.id,
                            motivoEstornoMap[m.id] || 'Estorno administrativo solicitado pela tesouraria'
                          )
                        }
                        className="p-1 text-rose-600 hover:bg-rose-50 rounded-lg"
                        title="Estornar remanejamento"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
