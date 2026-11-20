import React, { useState } from 'react';
import { PrestacaoContas, User, Filial, Receita, Despesa, AberturaFinanceiraUnidade, TransferenciaCustodia } from '../types';
import {
  canAccessTab,
  canDarCienciaDirigente,
  canDevolverPrestacao,
  canHomologarPrestacao,
  canSubmeterPrestacao,
  isSedeTreasuryUser
} from '../lib/permissions';
import {
  calcularPosicaoFinanceiraSegregada,
  getProximoMes
} from '../utils/financeiroSegregado';
import { useCompetencia } from '../context/CompetenciaContext';
import {
  ClipboardCheck,
  CheckCircle2,
  AlertCircle,
  Shield,
  Check,
  X,
  Lock,
  Send,
  Hash,
  ArrowRight
} from 'lucide-react';

interface PrestacoesListProps {
  prestacoes: PrestacaoContas[];
  onAddPrestacao: (pr: any) => Promise<void>;
  onApprovePrestacao: (id: string, action: 'Aprovado' | 'Rejeitado', observacoes?: string) => Promise<void>;
  onDarCienciaDirigente?: (id: string, observacoes?: string) => Promise<void>;
  onUpdatePrestacao?: (id: string, partial: Partial<PrestacaoContas>) => Promise<void>;
  currentUser: User;
  currentFilial: Filial;
  receitas: Receita[];
  despesas: Despesa[];
  aberturas?: AberturaFinanceiraUnidade[];
  transferenciasCustodia?: TransferenciaCustodia[];
  closedMonths?: string[];
  portalMode: string;
  filiais: Filial[];
}

export default function PrestacoesList({
  prestacoes,
  onAddPrestacao,
  onApprovePrestacao,
  onDarCienciaDirigente,
  currentUser,
  currentFilial,
  receitas,
  despesas,
  aberturas = [],
  transferenciasCustodia = [],
  closedMonths = [],
  filiais
}: PrestacoesListProps) {
  const { competenciaAtiva } = useCompetencia();
  const [selectedMes, setSelectedMes] = useState<string>(competenciaAtiva || '2026-11');
  const [obsSubmissao, setObsSubmissao] = useState<string>('');
  const [feedback, setFeedback] = useState<{ tipo: 'ok' | 'err'; texto: string } | null>(null);
  const [rejeicaoTarget, setRejeicaoTarget] = useState<PrestacaoContas | null>(null);
  const [motivoRejeicao, setMotivoRejeicao] = useState<string>('');
  const [isBusy, setIsBusy] = useState<boolean>(false);

  const isSedeViewer = currentUser.filialId === 'SEDE';
  const targetFilialId = isSedeViewer
    ? (currentFilial?.id || currentUser.filialId)
    : currentUser.filialId;

  const prestacoesVisiveis = isSedeViewer
    ? prestacoes
    : prestacoes.filter(p => p.filialId === currentUser.filialId);

  const submissaoPerm = canSubmeterPrestacao(currentUser, targetFilialId);
  if (!canAccessTab(currentUser, 'prestacoes')) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 border border-rose-200 dark:border-rose-900 text-center space-y-2">
        <Lock className="h-8 w-8 text-rose-500 mx-auto" />
        <h2 className="text-base font-black text-slate-900 dark:text-white">Acesso Negado à Prestação de Contas (RBAC)</h2>
        <p className="text-xs text-slate-500">
          Seu perfil ({currentUser.role}) não possui acesso a este módulo.
        </p>
      </div>
    );
  }
  const posicaoSubmissao = calcularPosicaoFinanceiraSegregada({
    filialId: targetFilialId,
    mesReferencia: selectedMes,
    receitas,
    despesas,
    aberturas,
    prestacoes,
    closedMonths,
    transferenciasInternas: transferenciasCustodia
  });

  const handleSubmeter = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setIsBusy(true);
    try {
      await onAddPrestacao({
        filialId: targetFilialId,
        mesReferencia: selectedMes,
        observacoes: obsSubmissao || `Submissão oficial da competência ${selectedMes}`
      });
      setObsSubmissao('');
      setFeedback({
        tipo: 'ok',
        texto: `Prestação ${targetFilialId}/${selectedMes} submetida com snapshot financeiro e hash determinístico. Aguardando ciência obrigatória do Dirigente Local.`
      });
    } catch (err: any) {
      setFeedback({
        tipo: 'err',
        texto: err?.message || 'Erro ao submeter prestação de contas.'
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleDarCiencia = async (pr: PrestacaoContas) => {
    setFeedback(null);
    setIsBusy(true);
    try {
      if (onDarCienciaDirigente) {
        await onDarCienciaDirigente(pr.id);
      }
      setFeedback({
        tipo: 'ok',
        texto: `Ciência do Dirigente Local concedida para ${pr.filialId}/${pr.mesReferencia}. Liberada para homologação exclusiva pela Tesouraria da Sede.`
      });
    } catch (err: any) {
      setFeedback({
        tipo: 'err',
        texto: err?.message || 'Não foi possível registrar a ciência do Dirigente Local.'
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleHomologar = async (pr: PrestacaoContas) => {
    setFeedback(null);
    setIsBusy(true);
    try {
      await onApprovePrestacao(pr.id, 'Aprovado');
      setFeedback({
        tipo: 'ok',
        texto: `Prestação ${pr.filialId}/${pr.mesReferencia} homologada! Competência selada e saldo transportado automaticamente para ${getProximoMes(pr.mesReferencia)}.`
      });
    } catch (err: any) {
      setFeedback({
        tipo: 'err',
        texto: err?.message || 'Homologação bloqueada por regra de governança.'
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmarDevolucao = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejeicaoTarget) return;
    if (!motivoRejeicao.trim()) {
      setFeedback({ tipo: 'err', texto: 'Informe o motivo obrigatório para devolver a prestação.' });
      return;
    }
    setIsBusy(true);
    setFeedback(null);
    try {
      await onApprovePrestacao(rejeicaoTarget.id, 'Rejeitado', motivoRejeicao.trim());
      setFeedback({
        tipo: 'ok',
        texto: `Prestação ${rejeicaoTarget.filialId}/${rejeicaoTarget.mesReferencia} devolvida para ajustes com motivo registrado em auditoria.`
      });
      setRejeicaoTarget(null);
      setMotivoRejeicao('');
    } catch (err: any) {
      setFeedback({
        tipo: 'err',
        texto: err?.message || 'Erro ao devolver prestação.'
      });
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <ClipboardCheck className="h-6 w-6 text-blue-600" />
            Prestações de Contas & Homologação Oficial
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Fluxo Canônico: Submissão (Tesouraria) ➔ Ciência Obrigatória (Dirigente Local) ➔ Homologação Exclusiva (Tesouraria Sede / 2º Tesoureiro)
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-2xl border text-xs font-bold flex items-center justify-between gap-3 ${
            feedback.tipo === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <span>{feedback.texto}</span>
          <button onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Card de Submissão Formal da Competência (apenas Tesoureiro / 2º Tesoureiro) */}
      {submissaoPerm.allowed && (
        <form
          onSubmit={handleSubmeter}
          className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Send className="h-4 w-4 text-blue-600" />
                Submeter Prestação da Competência ({currentFilial?.name || targetFilialId})
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Gera snapshot imutável e hash determinístico SHA-SSOT para ciência do Dirigente e homologação da Sede.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-[11px] font-bold text-slate-500">Competência:</label>
              <select
                value={selectedMes}
                onChange={(e) => setSelectedMes(e.target.value)}
                className="text-xs font-black p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="2026-12">2026-12</option>
                <option value="2026-11">2026-11 (Ciclo Ativo)</option>
                <option value="2026-10">2026-10</option>
                <option value="2026-09">2026-09</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Entradas Ativas</span>
              <span className="font-black text-emerald-600">R$ {posicaoSubmissao.totalEntradasAtivas.toFixed(2)}</span>
            </div>
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Saídas Ativas</span>
              <span className="font-black text-rose-600">R$ {posicaoSubmissao.totalSaidas.toFixed(2)}</span>
            </div>
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Saldo Físico Final</span>
              <span className="font-black text-slate-900 dark:text-white">R$ {posicaoSubmissao.saldoAtualFisico.toFixed(2)}</span>
            </div>
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Saldo Banco / PIX Final</span>
              <span className="font-black text-blue-600">R$ {posicaoSubmissao.saldoAtualBanco.toFixed(2)}</span>
            </div>
          </div>

          {posicaoSubmissao.bloqueioAbertura && (
            <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2 font-bold">
              <Lock className="h-4 w-4 text-rose-600 shrink-0" />
              <span>
                Submissão bloqueada (Fail-Closed): Certificado de abertura ausente ou inválido ({posicaoSubmissao.motivoBloqueio || 'CERTIFICADO_AUSENTE'}).
              </span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              placeholder="Observações da submissão (opcional)"
              value={obsSubmissao}
              onChange={(e) => setObsSubmissao(e.target.value)}
              className="flex-1 text-xs p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={isBusy || Boolean(posicaoSubmissao.bloqueioAbertura)}
              className="px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-black text-xs cursor-pointer flex items-center justify-center gap-2"
            >
              <Send className="h-3.5 w-3.5" />
              Submeter Prestação
            </button>
          </div>
        </form>
      )}

      {/* Tabela de Prestações e Ações de Governança */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 md:p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300 block md:table">
            <thead className="hidden md:table-header-group bg-slate-100 dark:bg-slate-800 text-slate-500 font-bold uppercase text-[10px]">
              <tr>
                <th className="px-2 py-2.5">Competência</th>
                <th className="px-2 py-2.5">Congregação</th>
                <th className="px-2 py-2.5">Enviado Por</th>
                <th className="px-2 py-2.5">Snapshot &amp; Hash</th>
                <th className="px-2 py-2.5 text-center">Ciência do Dirigente</th>
                <th className="px-2 py-2.5 text-center">Situação</th>
                <th className="px-2 py-2.5 text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="block md:table-row-group space-y-3 md:space-y-0 md:divide-y md:divide-slate-100 dark:md:divide-slate-800">
              {prestacoesVisiveis.map(pr => {
                const filialNome = filiais.find(f => f.id === pr.filialId)?.name || pr.filialId;
                const temVisto = Boolean(
                  pr.vistoDirigenteLocal || pr.governancaDirigente?.cienciaStatus === 'Ciência Concedida'
                );
                const cienciaCheck = canDarCienciaDirigente(currentUser, pr);
                const devolverCheck = canDevolverPrestacao(currentUser, pr);
                const homologarCheck = canHomologarPrestacao(currentUser, pr);
                const isSedeTreasury = isSedeTreasuryUser(currentUser);
                const estaHomologada = pr.status === 'Aprovado' || pr.status === 'Homologada';

                return (
                  <tr
                    key={pr.id}
                    className="block md:table-row rounded-2xl md:rounded-none border border-slate-200 dark:border-slate-800 md:border-0 p-3.5 md:p-0 bg-slate-50/70 dark:bg-slate-800/40 md:bg-transparent hover:bg-slate-50 dark:hover:bg-slate-850/50 space-y-2 md:space-y-0"
                  >
                    <td className="flex md:table-cell items-center justify-between gap-2 px-0 py-0.5 md:px-2 md:py-2.5 font-extrabold text-slate-900 dark:text-white whitespace-nowrap">
                      <span className="md:hidden text-[10px] font-bold uppercase text-slate-400">Competência</span>
                      <span>
                        {pr.mesReferencia}
                        <span className="ml-1.5 md:ml-0 md:block text-[10px] font-semibold text-slate-400">v{pr.versao || 1}</span>
                      </span>
                    </td>
                    <td className="flex md:table-cell items-start justify-between gap-2 px-0 py-0.5 md:px-2 md:py-2.5 font-bold leading-snug">
                      <span className="md:hidden text-[10px] font-bold uppercase text-slate-400 shrink-0">Congregação</span>
                      <span className="block text-right md:text-left md:w-[115px] whitespace-normal break-words">{filialNome}</span>
                    </td>
                    <td className="flex md:table-cell items-start justify-between gap-2 px-0 py-0.5 md:px-2 md:py-2.5 text-slate-500 leading-snug">
                      <span className="md:hidden text-[10px] font-bold uppercase text-slate-400 shrink-0">Enviado Por</span>
                      <div className="text-right md:text-left md:w-[135px] whitespace-normal break-words min-w-0">
                        {pr.enviadoPor || 'Tesouraria'}
                        {pr.analisadoPor && (
                          <span className="block text-[10px] text-slate-400">
                            Analisado por: {pr.analisadoPor}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="flex md:table-cell flex-col gap-1 px-0 py-0.5 md:px-2 md:py-2.5">
                      <span className="md:hidden text-[10px] font-bold uppercase text-slate-400">Snapshot &amp; Hash</span>
                      {pr.hashIntegridade ? (
                        <div className="space-y-0.5 md:w-[135px] whitespace-normal min-w-0">
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded-md break-all max-w-full">
                            <Hash className="h-3 w-3 shrink-0" /> {pr.hashIntegridade}
                          </span>
                          {pr.snapshotFinanceiro && (
                            <span className="block text-[10px] text-slate-500">
                              Físico R$ {pr.snapshotFinanceiro.saldoAtualFisico.toFixed(2)} | Banco R$ {pr.snapshotFinanceiro.saldoAtualBanco.toFixed(2)}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="block md:w-[135px] text-[10px] text-slate-400">Sem snapshot</span>
                      )}
                    </td>
                    <td className="flex md:table-cell items-center justify-between gap-2 px-0 py-0.5 md:px-2 md:py-2.5 md:text-center">
                      <span className="md:hidden text-[10px] font-bold uppercase text-slate-400">Ciência do Dirigente</span>
                      {temVisto ? (
                        <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full inline-flex items-center gap-1 whitespace-nowrap">
                          <CheckCircle2 className="h-3 w-3 shrink-0" /> Concedida
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold text-amber-600 bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 rounded-full inline-flex items-center gap-1 whitespace-nowrap">
                          <AlertCircle className="h-3 w-3 shrink-0" /> Pendente
                        </span>
                      )}
                    </td>
                    <td className="flex md:table-cell items-start justify-between gap-2 px-0 py-0.5 md:px-2 md:py-2.5 md:text-center">
                      <span className="md:hidden text-[10px] font-bold uppercase text-slate-400 shrink-0 pt-0.5">Situação</span>
                      <div className="text-right md:text-center">
                        <span
                          className={`inline-block md:max-w-[145px] whitespace-normal text-[10px] font-black uppercase px-2 py-0.5 rounded-full leading-tight ${
                            estaHomologada
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : pr.status === 'Rejeitado'
                                ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          }`}
                        >
                          {pr.situacao || 'Em análise'}
                        </span>
                        {pr.motivoRejeicao && (
                          <span className="block md:max-w-[145px] text-[10px] text-rose-600 mt-1 break-words">
                            Motivo: {pr.motivoRejeicao}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="block md:table-cell pt-2 mt-1 border-t border-slate-200/80 dark:border-slate-700/80 md:border-0 md:mt-0 md:px-2 md:py-2.5 text-center">
                      <div className="flex flex-col items-stretch md:items-center justify-center gap-1.5">
                        {/* Ação exclusiva do Dirigente Local da própria unidade */}
                        {cienciaCheck.allowed && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDarCiencia(pr)}
                            className="w-full md:w-auto px-2.5 py-1.5 md:py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[10px] cursor-pointer whitespace-nowrap text-center"
                          >
                            Dar Ciência (Dirigente)
                          </button>
                        )}

                        {/* Ação exclusiva da Tesouraria da Sede e seu Substituto Autorizado */}
                        {isSedeTreasury && !estaHomologada && (
                          <div className="flex items-center justify-center gap-1.5 w-full md:w-auto">
                            {homologarCheck.allowed ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleHomologar(pr)}
                                className="w-full md:w-auto px-2.5 py-1.5 md:py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                              >
                                <Check className="h-3 w-3 shrink-0" /> Homologar
                              </button>
                            ) : (
                              <span
                                title={homologarCheck.reason}
                                className="w-full md:w-auto px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 font-bold text-[10px] inline-flex items-center justify-center gap-1 whitespace-nowrap"
                              >
                                <Lock className="h-3 w-3 shrink-0" /> {temVisto ? 'Bloqueado (Segregação)' : 'Aguardando Ciência'}
                              </span>
                            )}
                          </div>
                        )}

                        {/* Devolução para correção: Dirigente Local (própria unidade) ou Tesouraria Sede */}
                        {devolverCheck.allowed && !estaHomologada && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setRejeicaoTarget(pr);
                              setMotivoRejeicao('');
                            }}
                            className="w-full md:w-auto px-2.5 py-1.5 md:py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <X className="h-3 w-3 shrink-0" /> Devolver para Correção
                          </button>
                        )}

                        {pr.status === 'Rejeitado' && canSubmeterPrestacao(currentUser, pr.filialId).allowed && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setSelectedMes(pr.mesReferencia);
                              setObsSubmissao(`Reenvio corrigido após devolução (v${(pr.versao || 1) + 1})`);
                              setFeedback({
                                tipo: 'ok',
                                texto: `Competência ${pr.mesReferencia} carregada no formulário acima para revisão e reenvio.`
                              });
                            }}
                            className="w-full md:w-auto px-2.5 py-1.5 md:py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <Send className="h-3 w-3 shrink-0" /> Preparar Correção / Reenvio
                          </button>
                        )}

                        {!isSedeTreasury && !cienciaCheck.allowed && !devolverCheck.allowed && !estaHomologada && (
                          <span className="text-[10px] text-slate-400 font-medium inline-flex items-center justify-center gap-1">
                            <Shield className="h-3 w-3 shrink-0" /> Homologação restrita à Tesouraria Sede
                          </span>
                        )}

                        {estaHomologada && (
                          <span className="text-[10px] font-bold text-emerald-600 inline-flex items-center justify-center gap-1 whitespace-nowrap">
                            <Lock className="h-3 w-3 shrink-0" /> Transportada <ArrowRight className="h-3 w-3 shrink-0" /> {getProximoMes(pr.mesReferencia)}
                          </span>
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

      {/* Modal de Devolução com Motivo Obrigatório */}
      {rejeicaoTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmarDevolucao}
            className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                Devolver Prestação {rejeicaoTarget.filialId} ({rejeicaoTarget.mesReferencia})
              </h3>
              <button
                type="button"
                onClick={() => setRejeicaoTarget(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1.5">
                Motivo da Devolução / Ajustes Necessários *
              </label>
              <textarea
                required
                rows={3}
                value={motivoRejeicao}
                onChange={(e) => setMotivoRejeicao(e.target.value)}
                placeholder="Ex: Divergência no comprovante do pagamento de energia..."
                className="w-full text-xs p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setRejeicaoTarget(null)}
                className="flex-1 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black cursor-pointer"
              >
                Confirmar Devolução
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
