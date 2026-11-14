import React, { useState } from 'react';
import { Despesa, User, Filial, PrestacaoContas, MeioFinanceiro } from '../types';
import { isCompetenciaFechada } from '../utils/financeiroSegregado';
import { can, Permission } from '../lib/permissions';
import { Receipt, Check, X, RotateCcw, Lock, AlertTriangle } from 'lucide-react';

interface DespesasListProps {
  despesas: Despesa[];
  onAddDespesa: (desp: any) => Promise<any>;
  onRetificarDespesa?: (
    id: string,
    motivo: string,
    substituicao?: Partial<Omit<Despesa, 'id' | 'criadoEm'>>
  ) => Promise<any>;
  closedMonths?: string[];
  prestacoes?: PrestacaoContas[];
  currentUser: User;
  currentFilial: Filial;
  onApproveDespesa: (id: string, action: 'Aprovado' | 'Rejeitado', motivo?: string) => Promise<void>;
  portalMode: string;
  filiais: Filial[];
}

export default function DespesasList({
  despesas,
  onRetificarDespesa,
  closedMonths = [],
  prestacoes = [],
  currentUser,
  currentFilial,
  onApproveDespesa,
  filiais
}: DespesasListProps) {
  const isSedeViewer = currentUser.filialId === 'SEDE';
  const [filtroFilial, setFiltroFilial] = useState<string>(
    isSedeViewer ? (currentFilial?.id || 'all') : currentUser.filialId
  );
  const [retificandoAlvo, setRetificandoAlvo] = useState<Despesa | null>(null);
  const [motivoRetificacao, setMotivoRetificacao] = useState<string>('');
  const [incluirSubstituta, setIncluirSubstituta] = useState<boolean>(true);
  const [novoValor, setNovoValor] = useState<string>('');
  const [novoMeio, setNovoMeio] = useState<'CAIXA_FISICO' | 'CONTA_BANCARIA'>('CAIXA_FISICO');
  const [novaDescricao, setNovaDescricao] = useState<string>('');
  const [erroRetificacao, setErroRetificacao] = useState<string | null>(null);

  const efetivoFiltro = isSedeViewer ? filtroFilial : currentUser.filialId;
  const podeHomologar = can(currentUser, Permission.HOMOLOGAR_PRESTACAO_SEDE);
  const podeRetificarDespesa = can(currentUser, Permission.RETIFICAR_DESPESA);

  const filtradas = despesas.filter(d => {
    if (efetivoFiltro !== 'all' && d.filialId !== efetivoFiltro) return false;
    return true;
  });

  const abrirModalRetificacao = (d: Despesa) => {
    setRetificandoAlvo(d);
    setMotivoRetificacao('');
    setIncluirSubstituta(true);
    setNovoValor(d.valor.toFixed(2).replace('.', ','));
    setNovoMeio(d.meioFinanceiro === 'CAIXA_FISICO' ? 'CAIXA_FISICO' : 'CONTA_BANCARIA');
    setNovaDescricao(d.descricao);
    setErroRetificacao(null);
  };

  const confirmarRetificacao = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!retificandoAlvo || !onRetificarDespesa) return;
    setErroRetificacao(null);
    try {
      const valNum = parseFloat(novoValor.replace('R$', '').trim().replace(/\./g, '').replace(',', '.'));
      await onRetificarDespesa(
        retificandoAlvo.id,
        motivoRetificacao,
        incluirSubstituta && Number.isFinite(valNum) && valNum > 0
          ? {
              valor: valNum,
              meioFinanceiro: novoMeio as MeioFinanceiro,
              formaPagamento: novoMeio === 'CAIXA_FISICO' ? 'Dinheiro Físico' : 'PIX',
              descricao: novaDescricao || retificandoAlvo.descricao
            }
          : undefined
      );
      setRetificandoAlvo(null);
    } catch (err: any) {
      setErroRetificacao(err?.message || 'Erro ao retificar despesa.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Receipt className="h-6 w-6 text-rose-500" />
            Lançamentos de Despesas & Pagamentos
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Controle de saídas, fornecedores, comprovantes e retificações auditáveis
          </p>
        </div>

        {isSedeViewer && (
          <select
            value={filtroFilial}
            onChange={(e) => setFiltroFilial(e.target.value)}
            className="text-xs font-bold p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
          >
            <option value="all">Todas as Unidades</option>
            {filiais.map(f => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </select>
        )}
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
            <thead className="bg-slate-100 dark:bg-slate-800 text-slate-500 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-3">Data</th>
                <th className="p-3">Unidade</th>
                <th className="p-3">Categoria</th>
                <th className="p-3">Descrição</th>
                <th className="p-3">Fornecedor</th>
                <th className="p-3 text-right">Valor</th>
                <th className="p-3 text-center">Status</th>
                <th className="p-3 text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtradas.map(d => {
                const mes = (d.data || '').slice(0, 7);
                const fechada = isCompetenciaFechada(mes, d.filialId, closedMonths, prestacoes);
                const isRetificado = Boolean(d.cancelado || d.statusContabil === 'RETIFICADO');

                return (
                  <tr key={d.id} className={`hover:bg-slate-50 dark:hover:bg-slate-850/50 ${isRetificado ? 'opacity-55' : ''}`}>
                    <td className="p-3 font-semibold">{d.data}</td>
                    <td className="p-3 font-bold">{d.filialId}</td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 font-bold">
                        {d.categoria}
                      </span>
                    </td>
                    <td className="p-3">
                      <span className={isRetificado ? 'line-through' : ''}>{d.descricao}</span>
                      {d.registroOriginalId && (
                        <span className="block text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold">
                          Retificadora de {d.registroOriginalId}
                        </span>
                      )}
                      {d.contaPagarId && (
                        <span className="block text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                          Conta a Pagar: {d.contaPagarId}
                        </span>
                      )}
                      {d.motivoRetificacao && (
                        <span className="block text-[10px] text-slate-400">
                          Motivo: {d.motivoRetificacao}
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-slate-500">{d.fornecedor || '—'}</td>
                    <td className={`p-3 text-right font-black text-rose-600 dark:text-rose-400 ${isRetificado ? 'line-through' : ''}`}>
                      R$ {d.valor.toFixed(2)}
                    </td>
                    <td className="p-3 text-center">
                      {isRetificado ? (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                          {d.statusContabil === 'RETIFICADO'
                            ? 'Retificado'
                            : d.statusContabil === 'ESTORNO'
                              ? 'Estorno'
                              : 'Cancelado'}
                        </span>
                      ) : (
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          d.status === 'Aprovado' || d.status === 'Efetivado'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                        }`}>
                          {d.status || 'Pendente'}
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        {podeHomologar && !isRetificado && d.status !== 'Aprovado' && (
                          <>
                            <button
                              onClick={() => onApproveDespesa(d.id, 'Aprovado')}
                              className="p-1.5 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                              title="Aprovar Despesa"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => onApproveDespesa(d.id, 'Rejeitado')}
                              className="p-1.5 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                              title="Recusar Despesa"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                        {!isRetificado && onRetificarDespesa && podeRetificarDespesa && (
                          fechada ? (
                            <span className="inline-flex items-center gap-1 text-[10px] text-slate-400 font-semibold" title="Competência fechada/homologada">
                              <Lock className="h-3 w-3" /> Selado
                            </span>
                          ) : (
                            <button
                              onClick={() => abrirModalRetificacao(d)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 font-bold text-[10px] cursor-pointer"
                              title="Retificar ou Estornar preservando original"
                            >
                              <RotateCcw className="h-3 w-3" /> Retificar
                            </button>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {retificandoAlvo && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-lg w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <RotateCcw className="h-5 w-5 text-amber-500" />
                Retificar / Estornar Despesa
              </h3>
              <button onClick={() => setRetificandoAlvo(null)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs space-y-1">
              <p><strong>Registro Original:</strong> {retificandoAlvo.id} ({retificandoAlvo.data})</p>
              <p><strong>Valor Original:</strong> R$ {retificandoAlvo.valor.toFixed(2)} — {retificandoAlvo.meioFinanceiro || retificandoAlvo.formaPagamento}</p>
              <p className="text-[11px] text-slate-500">O registro original será preservado integralmente como RETIFICADO na trilha de auditoria.</p>
            </div>

            {erroRetificacao && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{erroRetificacao}</span>
              </div>
            )}

            <form onSubmit={confirmarRetificacao} className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Motivo da Retificação / Estorno *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Correção de valor ou custódia da nota fiscal"
                  value={motivoRetificacao}
                  onChange={(e) => setMotivoRetificacao(e.target.value)}
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={incluirSubstituta}
                  onChange={(e) => setIncluirSubstituta(e.target.checked)}
                />
                <span>Gerar nova despesa retificadora vinculada</span>
              </label>

              {incluirSubstituta && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="text-xs font-bold block mb-1">Valor Correto (R$)</label>
                    <input
                      type="text"
                      value={novoValor}
                      onChange={(e) => setNovoValor(e.target.value)}
                      required
                      className="w-full text-xs font-bold p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold block mb-1">Custódia Correta</label>
                    <select
                      value={novoMeio}
                      onChange={(e) => setNovoMeio(e.target.value as 'CAIXA_FISICO' | 'CONTA_BANCARIA')}
                      className="w-full text-xs font-bold p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                    >
                      <option value="CAIXA_FISICO">Caixa Físico (Dinheiro)</option>
                      <option value="CONTA_BANCARIA">Conta Bancária / PIX</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-xs font-bold block mb-1">Descrição Atualizada</label>
                    <input
                      type="text"
                      value={novaDescricao}
                      onChange={(e) => setNovaDescricao(e.target.value)}
                      className="w-full text-xs p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRetificandoAlvo(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black cursor-pointer"
                >
                  Confirmar Retificação
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
