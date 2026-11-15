import React, { useState, useEffect, useMemo } from 'react';
import {
  Filial,
  PrestacaoContas,
  Receita,
  Despesa,
  ContaPagar,
  User,
  MeioFinanceiro,
  ExcecaoRepasse,
  RepasseInstitucionalRecebido
} from '../types';
import { calcularRepasseInstitucional } from '../lib/repasseEngine';
import { databaseService } from '../lib/databaseService';
import { X, CheckCircle2, Building2, ShieldCheck } from 'lucide-react';

interface ConsolidacaoRepassesModalProps {
  isOpen: boolean;
  onClose: () => void;
  competencia: string;
  filiais: Filial[];
  prestacoes: PrestacaoContas[];
  receitas: Receita[];
  despesas: Despesa[];
  contasPagar: ContaPagar[];
  currentUser: User;
  onConfirmarRecebimento: (params: {
    filialId: string;
    competencia: string;
    valor: number;
    contaDestino: MeioFinanceiro;
    observacoes?: string;
  }) => Promise<void>;
}

export default function ConsolidacaoRepassesModal({
  isOpen,
  onClose,
  competencia,
  filiais,
  prestacoes,
  receitas,
  despesas,
  contasPagar,
  onConfirmarRecebimento
}: ConsolidacaoRepassesModalProps) {
  const [excecoes, setExcecoes] = useState<ExcecaoRepasse[]>([]);
  const [repassesRecebidos, setRepassesRecebidos] = useState<RepasseInstitucionalRecebido[]>([]);
  const [contaDestino, setContaDestino] = useState<MeioFinanceiro>('CONTA_BANCARIA');
  const [confirmandoId, setConfirmandoId] = useState<string | null>(null);
  const [obsMap, setObsMap] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isOpen) return;
    Promise.all([
      databaseService.getExcecoesRepasse(),
      databaseService.getRepassesInstitucionaisRecebidos(competencia)
    ]).then(([excs, reps]) => {
      setExcecoes(excs);
      setRepassesRecebidos(reps);
    });
  }, [isOpen, competencia]);

  const linhas = useMemo(() => {
    return filiais
      .filter(f => f.id !== 'SEDE' && !f.isSede && f.ativa !== false)
      .map(filial => {
        const calc = calcularRepasseInstitucional({
          filial,
          competencia,
          receitas,
          despesas,
          contasPagar,
          excecoesCadastradas: excecoes
        });
        const confirmadoSede = repassesRecebidos
          .filter(r => (r.filialOrigemId || r.filialId) === filial.id)
          .reduce((acc, r) => acc + Number(r.valor || 0), 0);
        const prestacao = prestacoes.find(
          p => p.filialId === filial.id && p.mesReferencia === competencia
        );
        return { filial, calc, confirmadoSede, prestacao };
      });
  }, [filiais, competencia, receitas, despesas, contasPagar, excecoes, repassesRecebidos, prestacoes]);

  if (!isOpen) return null;

  const handleConfirm = async (filialId: string, valor: number) => {
    setConfirmandoId(filialId);
    try {
      await onConfirmarRecebimento({
        filialId,
        competencia,
        valor,
        contaDestino,
        observacoes: obsMap[filialId] || 'Recebimento conferido pela Tesouraria Geral Sede.'
      });
      const updated = await databaseService.getRepassesInstitucionaisRecebidos(competencia);
      setRepassesRecebidos(updated);
    } finally {
      setConfirmandoId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-4xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-amber-400" />
            <div>
              <h3 className="text-sm font-black">Consolidação de Repasses à Sede ({competencia})</h3>
              <p className="text-[11px] text-slate-300">
                Apuração oficial de 30% descontando receitas isentas e compensações validadas
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white p-1">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-6 py-3 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs">
          <span className="font-bold text-slate-600 dark:text-slate-300">Conta de Recebimento na Sede:</span>
          <select
            value={contaDestino}
            onChange={e => setContaDestino(e.target.value as MeioFinanceiro)}
            className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 font-semibold text-slate-800 dark:text-slate-100"
          >
            <option value="CONTA_BANCARIA">Banco / PIX Sede</option>
            <option value="CAIXA_FISICO">Caixa Físico Sede</option>
          </select>
        </div>

        <div className="p-6 overflow-y-auto space-y-3 text-xs">
          {linhas.map(({ filial, calc, confirmadoSede }) => {
            const apagar = Number(calc.repasseLiquidoAPagar || 0);
            return (
              <div
                key={filial.id}
                className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Building2 className="h-4 w-4 text-blue-600" />
                    {filial.name}
                    {calc.isento && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                        Isenta ({calc.atoAutorizativo})
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-3 text-[11px] text-slate-600 dark:text-slate-300">
                    <span>Base Elegível: <strong>R$ {(calc.baseCalculo || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong></span>
                    <span>Alíquota: <strong>{calc.percentualRepasse}%</strong></span>
                    <span>Devido: <strong>R$ {(calc.repasseDevidoBruto || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong></span>
                    <span>Já Pago / Confirmado: <strong className="text-emerald-600">R$ {Math.max(calc.repasseJaPago || 0, confirmadoSede).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong></span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {apagar > 0 && confirmadoSede < apagar ? (
                    <>
                      <input
                        type="text"
                        placeholder="Observação do recebimento"
                        value={obsMap[filial.id] || ''}
                        onChange={e => setObsMap(prev => ({ ...prev, [filial.id]: e.target.value }))}
                        className="px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs w-44"
                      />
                      <button
                        type="button"
                        disabled={confirmandoId === filial.id}
                        onClick={() => handleConfirm(filial.id, apagar)}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold flex items-center gap-1"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Confirmar R$ {apagar.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </button>
                    </>
                  ) : (
                    <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                      {calc.statusRepasse || 'LIQUIDADO'}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
