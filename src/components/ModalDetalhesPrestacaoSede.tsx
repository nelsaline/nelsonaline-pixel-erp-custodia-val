import React, { useState, useMemo } from 'react';
import {
  Filial,
  PrestacaoContas,
  Receita,
  Despesa,
  ContaPagar,
  User
} from '../types';
import {
  calcularPosicaoFinanceiraSegregada,
  isReceitaAtivaParaCalculo,
  isDespesaAtivaParaCalculo
} from '../utils/financeiroSegregado';
import { isSedeTreasuryUser } from '../lib/permissions';
import { X, CheckCircle2, FileText } from 'lucide-react';

interface ModalDetalhesPrestacaoSedeProps {
  isOpen: boolean;
  onClose: () => void;
  filial: Filial | null;
  competencia: string;
  prestacao: PrestacaoContas | null;
  receitas: Receita[];
  despesas: Despesa[];
  contasPagar?: ContaPagar[];
  currentUser: User;
  onHomologarSede?: (prestacaoId: string, parecer: string) => void | Promise<void>;
}

export default function ModalDetalhesPrestacaoSede({
  isOpen,
  onClose,
  filial,
  competencia,
  prestacao,
  receitas,
  despesas,
  currentUser,
  onHomologarSede
}: ModalDetalhesPrestacaoSedeProps) {
  const [parecer, setParecer] = useState('Prestação conferida e regular perante a Tesouraria Geral da Sede.');
  const [submitting, setSubmitting] = useState(false);

  const posicao = useMemo(() => {
    if (!filial || !competencia) return null;
    return calcularPosicaoFinanceiraSegregada({
      filialId: filial.id,
      mesReferencia: competencia,
      receitas,
      despesas
    });
  }, [filial, competencia, receitas, despesas]);

  if (!isOpen || !prestacao || !filial) return null;

  const receitasMes = receitas.filter(
    r => r.filialId === filial.id && (r.data || '').startsWith(competencia) && isReceitaAtivaParaCalculo(r)
  );
  const despesasMes = despesas.filter(
    d => d.filialId === filial.id && (d.data || '').startsWith(competencia) && isDespesaAtivaParaCalculo(d)
  );

  const canHomologar = Boolean(onHomologarSede) && isSedeTreasuryUser(currentUser) && prestacao.situacao !== 'Homologada pela Sede';

  const handleHomologar = async () => {
    if (!onHomologarSede) return;
    setSubmitting(true);
    try {
      await onHomologarSede(prestacao.id, parecer);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-3xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-blue-400" />
            <div>
              <h3 className="text-sm font-black">Auditoria de Prestação — {filial.name}</h3>
              <p className="text-[11px] text-slate-300">
                Competência {competencia} • Situação: {prestacao.situacao || prestacao.status}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white p-1">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4 text-xs">
          {posicao && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] text-slate-500 font-bold">Receitas Ativas</div>
                <div className="font-black text-emerald-600">
                  R$ {posicao.totalEntradasAtivas.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] text-slate-500 font-bold">Despesas Ativas</div>
                <div className="font-black text-rose-600">
                  R$ {posicao.totalSaidas.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] text-slate-500 font-bold">Caixa Físico</div>
                <div className="font-black text-slate-900 dark:text-white">
                  R$ {posicao.saldoAtualFisico.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] text-slate-500 font-bold">Banco / PIX</div>
                <div className="font-black text-blue-600">
                  R$ {posicao.saldoAtualBanco.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
              <div className="font-bold text-slate-800 dark:text-slate-200 mb-2">
                Receitas do Período ({receitasMes.length})
              </div>
              <div className="max-h-48 overflow-y-auto space-y-1.5">
                {receitasMes.map(r => (
                  <div key={r.id} className="flex justify-between border-b border-slate-100 dark:border-slate-800 pb-1">
                    <span className="truncate pr-2">{r.categoria} — {r.descricao}</span>
                    <strong className="text-emerald-600 shrink-0">
                      R$ {r.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </strong>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
              <div className="font-bold text-slate-800 dark:text-slate-200 mb-2">
                Despesas do Período ({despesasMes.length})
              </div>
              <div className="max-h-48 overflow-y-auto space-y-1.5">
                {despesasMes.map(d => (
                  <div key={d.id} className="flex justify-between border-b border-slate-100 dark:border-slate-800 pb-1">
                    <span className="truncate pr-2">{d.categoria} — {d.descricao}</span>
                    <strong className="text-rose-600 shrink-0">
                      R$ {d.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </strong>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {canHomologar && (
            <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900 space-y-3">
              <label className="block font-bold text-emerald-900 dark:text-emerald-200">
                Parecer de Homologação da Sede
              </label>
              <textarea
                rows={2}
                value={parecer}
                onChange={e => setParecer(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-800 text-xs"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleHomologar}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold flex items-center gap-1.5"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {submitting ? 'Homologando...' : 'Homologar Prestação na Sede'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
