import React, { useState } from 'react';
import { ContaPagar, User, Filial, MeioFinanceiro } from '../types';
import { CalendarClock, AlertTriangle, X } from 'lucide-react';
import { can, Permission } from '../lib/permissions';

interface ContasPagarListProps {
  contasPagar: ContaPagar[];
  onAddContaPagar: (c: any) => Promise<void>;
  onPayConta: (id: string, data: string, forma?: string, meio?: MeioFinanceiro) => Promise<void>;
  currentUser: User;
  currentFilial: Filial;
  portalMode: string;
  filiais: Filial[];
}

export default function ContasPagarList({
  contasPagar,
  onPayConta,
  currentUser
}: ContasPagarListProps) {
  const [formasPagamento, setFormasPagamento] = useState<Record<string, string>>({});
  const [erroBaixa, setErroBaixa] = useState<string | null>(null);
  const [processandoId, setProcessandoId] = useState<string | null>(null);
  const podeGerirContas = can(currentUser, Permission.GERIR_CONTAS_PAGAR);

  const handleBaixar = async (conta: ContaPagar) => {
    setErroBaixa(null);
    setProcessandoId(conta.id);
    const forma = formasPagamento[conta.id] || conta.formaPagamento || 'PIX';
    const meio: MeioFinanceiro = forma.toLowerCase().includes('dinheiro')
      ? 'CAIXA_FISICO'
      : 'CONTA_BANCARIA';
    try {
      await onPayConta(conta.id, new Date().toISOString().split('T')[0], forma, meio);
    } catch (err: any) {
      setErroBaixa(err?.message || 'Não foi possível baixar a conta por regra de custódia ou competência.');
    } finally {
      setProcessandoId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <CalendarClock className="h-6 w-6 text-amber-500" />
            Contas a Pagar & Agendamentos
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Boletos, água, energia, aluguel e obrigações fixas (com baixa automática em Despesas e trava de custódia)
          </p>
        </div>
      </div>

      {erroBaixa && (
        <div className="bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 rounded-2xl p-4 flex items-start justify-between gap-3 text-xs text-rose-800 dark:text-rose-200">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <strong className="block font-black">Bloqueio na Baixa da Conta</strong>
              <span>{erroBaixa}</span>
            </div>
          </div>
          <button onClick={() => setErroBaixa(null)} className="text-rose-500 hover:text-rose-700">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
            <thead className="bg-slate-100 dark:bg-slate-800 text-slate-500 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-3">Vencimento</th>
                <th className="p-3">Fornecedor</th>
                <th className="p-3">Categoria</th>
                <th className="p-3">Unidade</th>
                <th className="p-3 text-right">Valor</th>
                <th className="p-3 text-center">Situação</th>
                <th className="p-3 text-center">Custódia / Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {contasPagar.map(c => {
                const formaAtual = formasPagamento[c.id] || c.formaPagamento || 'PIX';
                return (
                  <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-850/50">
                    <td className="p-3 font-semibold">{c.vencimento}</td>
                    <td className="p-3 font-bold">{c.fornecedor}</td>
                    <td className="p-3">{c.categoria}</td>
                    <td className="p-3">{c.filialId}</td>
                    <td className="p-3 text-right font-black text-slate-900 dark:text-white">
                      R$ {c.valor.toFixed(2)}
                    </td>
                    <td className="p-3 text-center">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        c.situacao === 'Pago'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      }`}>
                        {c.situacao}{c.pagoEm ? ` (${c.pagoEm})` : ''}
                      </span>
                    </td>
                    <td className="p-3 text-center">
                      {c.situacao !== 'Pago' ? (
                        podeGerirContas ? (
                          <div className="flex items-center justify-center gap-2">
                            <select
                              value={formaAtual}
                              onChange={(e) => setFormasPagamento(prev => ({ ...prev, [c.id]: e.target.value }))}
                              className="text-[10px] font-bold px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                            >
                              <option value="PIX">PIX / Banco</option>
                              <option value="Dinheiro Físico">Dinheiro Físico</option>
                            </select>
                            <button
                              disabled={processandoId === c.id}
                              onClick={() => handleBaixar(c)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-[10px] cursor-pointer"
                            >
                              {processandoId === c.id ? 'Baixando...' : 'Baixar Conta'}
                            </button>
                          </div>
                        ) : (
                          <span className="text-[10px] text-slate-400">Somente Leitura</span>
                        )
                      ) : (
                        <span className="text-[10px] text-slate-400">
                          {c.formaPagamento || 'PIX'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
