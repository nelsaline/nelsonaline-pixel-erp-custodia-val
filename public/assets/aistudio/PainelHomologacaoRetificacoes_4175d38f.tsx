import React, { useState, useEffect } from 'react';
import { User, SolicitacaoRetificacao, Receita, Despesa } from '../../types';
import { databaseService } from '../../lib/databaseService';
import { processarAprovacaoRetificacao, processarRecusaRetificacao } from '../../lib/retificacaoEngine';
import { 
  CheckCircle2, 
  XCircle, 
  Clock, 
  AlertCircle, 
  ArrowRight, 
  Search, 
  Filter, 
  FileText, 
  Building2, 
  Calendar, 
  User as UserIcon,
  ShieldCheck,
  RotateCcw,
  Eye,
  Check,
  X
} from 'lucide-react';

interface PainelHomologacaoRetificacoesProps {
  currentUser: User;
  onRetificacaoProcessada?: () => void;
}

export const PainelHomologacaoRetificacoes: React.FC<PainelHomologacaoRetificacoesProps> = ({
  currentUser,
  onRetificacaoProcessada
}) => {
  const [solicitacoes, setSolicitacoes] = useState<SolicitacaoRetificacao[]>([]);
  const [receitas, setReceitas] = useState<Receita[]>([]);
  const [despesas, setDespesas] = useState<Despesa[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [filtroStatus, setFiltroStatus] = useState<'TODAS' | 'PENDENTE' | 'APROVADA' | 'RECUSADA'>('PENDENTE');
  const [busca, setBusca] = useState('');
  
  // Ação em andamento
  const [processandoId, setProcessandoId] = useState<string | null>(null);
  const [solicitacaoRecusaModal, setSolicitacaoRecusaModal] = useState<SolicitacaoRetificacao | null>(null);
  const [motivoRecusa, setMotivoRecusa] = useState('');
  const [parecerSede, setParecerSede] = useState('');
  const [mensagemSucesso, setMensagemSucesso] = useState<string | null>(null);
  const [mensagemErro, setMensagemErro] = useState<string | null>(null);

  const carregarSolicitacoes = async () => {
    setCarregando(true);
    try {
      const [list, recs, desps] = await Promise.all([
        databaseService.getSolicitacoesRetificacao(),
        databaseService.getReceitas(),
        databaseService.getDespesas()
      ]);
      // Ordenar por data decrescente
      list.sort((a, b) => new Date(b.dataSolicitacao).getTime() - new Date(a.dataSolicitacao).getTime());
      setSolicitacoes(list);
      setReceitas(recs);
      setDespesas(desps);
    } catch (e) {
      console.error('Erro ao buscar solicitações de retificação:', e);
    } finally {
      setCarregando(false);
    }
  };

  useEffect(() => {
    carregarSolicitacoes();
  }, []);

  const solicitacoesFiltradas = solicitacoes.filter(s => {
    if (filtroStatus !== 'TODAS' && s.status !== filtroStatus) return false;
    if (busca.trim()) {
      const termo = busca.toLowerCase();
      const matchFilial = (s.filialId || '').toLowerCase().includes(termo);
      const matchDesc = (s.dadosPropostos?.descricao || '').toLowerCase().includes(termo);
      const matchSolicitante = (s.solicitanteNome || '').toLowerCase().includes(termo);
      const matchMotivo = (s.motivoErro || '').toLowerCase().includes(termo);
      return matchFilial || matchDesc || matchSolicitante || matchMotivo;
    }
    return true;
  });

  const handleAprovar = async (sol: SolicitacaoRetificacao) => {
    if (!window.confirm(`Confirma a homologação da retificação da solicitação ${sol.id}? Isso gerará o estorno compensatório e o novo lançamento automaticamente.`)) {
      return;
    }

    setProcessandoId(sol.id);
    setMensagemErro(null);
    setMensagemSucesso(null);

    try {
      const resultado = await processarAprovacaoRetificacao(
        sol.id,
        {
          id: currentUser.id,
          nome: currentUser.name,
          cargo: currentUser.role || 'Tesoureiro Geral Sede'
        },
        'Homologado formalmente pela Tesouraria Geral da Sede.'
      );

      setMensagemSucesso(`Retificação homologada com sucesso! Tríade gerada com estorno ${resultado.lancamentoEstorno.id}.`);
      await carregarSolicitacoes();
      if (onRetificacaoProcessada) onRetificacaoProcessada();
    } catch (err: any) {
      console.error('Erro ao aprovar retificação:', err);
      setMensagemErro(err?.message || 'Falha ao homologar retificação.');
    } finally {
      setProcessandoId(null);
    }
  };

  const handleConfirmarRecusa = async () => {
    if (!solicitacaoRecusaModal) return;
    if (!motivoRecusa.trim()) {
      alert('Por favor, informe o motivo formal da recusa.');
      return;
    }

    setProcessandoId(solicitacaoRecusaModal.id);
    setMensagemErro(null);
    setMensagemSucesso(null);

    try {
      await processarRecusaRetificacao(
        solicitacaoRecusaModal.id,
        {
          id: currentUser.id,
          nome: currentUser.name,
          cargo: currentUser.role || 'Tesoureiro Geral Sede'
        },
        motivoRecusa.trim(),
        parecerSede.trim() || 'Recusado após análise da Tesouraria Geral.'
      );

      setMensagemSucesso(`Solicitação ${solicitacaoRecusaModal.id} recusada com parecer registrado.`);
      setSolicitacaoRecusaModal(null);
      setMotivoRecusa('');
      setParecerSede('');
      await carregarSolicitacoes();
      if (onRetificacaoProcessada) onRetificacaoProcessada();
    } catch (err: any) {
      console.error('Erro ao recusar solicitação:', err);
      setMensagemErro(err?.message || 'Falha ao registrar recusa.');
    } finally {
      setProcessandoId(null);
    }
  };

  const pendentesCount = solicitacoes.filter(s => s.status === 'PENDENTE').length;

  return (
    <div className="space-y-6">
      {/* Header do Cockpit */}
      <div className="bg-slate-900 rounded-2xl p-6 text-white shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
              Cockpit de Homologação de Retificações
              {pendentesCount > 0 && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500 text-slate-950 animate-pulse">
                  {pendentesCount} {pendentesCount === 1 ? 'pendente' : 'pendentes'}
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-300">
              Análise e aprovação formal da Tesouraria Geral Sede para estornos compensatórios e novos lançamentos
            </p>
          </div>
        </div>

        {/* Filtros rápidos */}
        <div className="flex items-center gap-2 bg-slate-800 p-1.5 rounded-xl border border-slate-700">
          {(['PENDENTE', 'TODAS', 'APROVADA', 'RECUSADA'] as const).map(st => (
            <button
              key={st}
              id={`btn-filtro-${st.toLowerCase()}`}
              onClick={() => setFiltroStatus(st)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                filtroStatus === st
                  ? 'bg-amber-500 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
              }`}
            >
              {st === 'TODAS' ? 'Todas' : st === 'PENDENTE' ? 'Pendentes' : st === 'APROVADA' ? 'Homologadas' : 'Recusadas'}
            </button>
          ))}
        </div>
      </div>

      {/* O estado da retificação OS-068 é exibido no próprio registro homologado; não há aviso global no cockpit. */}

      {/* Alertas de Notificação */}
      {mensagemSucesso && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-xs font-medium flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{mensagemSucesso}</span>
          </div>
          <button onClick={() => setMensagemSucesso(null)} className="text-emerald-600 hover:text-emerald-900">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {mensagemErro && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-xl text-xs font-medium flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600" />
            <span>{mensagemErro}</span>
          </div>
          <button onClick={() => setMensagemErro(null)} className="text-rose-600 hover:text-rose-900">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Barra de Busca */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
        <input
          type="text"
          id="input-busca-retificacoes"
          value={busca}
          onChange={e => setBusca(e.target.value)}
          placeholder="Buscar por congregação, descrição, solicitante ou motivo..."
          className="w-full pl-9 pr-4 py-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none text-slate-800 shadow-sm"
        />
      </div>

      {/* Lista de Solicitações */}
      {carregando ? (
        <div className="p-12 text-center text-slate-400 text-xs flex flex-col items-center gap-2">
          <RotateCcw className="w-6 h-6 animate-spin text-amber-500" />
          Carregando solicitações da SSOT...
        </div>
      ) : solicitacoesFiltradas.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-500 space-y-2">
          <CheckCircle2 className="w-10 h-10 text-slate-300 mx-auto" />
          <h4 className="text-sm font-bold text-slate-700">Nenhuma solicitação encontrada</h4>
          <p className="text-xs text-slate-400">
            {filtroStatus === 'PENDENTE'
              ? 'Não há retificações pendentes de análise no momento.'
              : 'Nenhum registro corresponde aos filtros selecionados.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {solicitacoesFiltradas.map(sol => {
            const isPendente = sol.status === 'PENDENTE';
            const isAprovada = sol.status === 'APROVADA';
            const isRecusada = sol.status === 'RECUSADA';
            const isEmProcessamento = processandoId === sol.id;

            const l1 = sol.tipoLancamento === 'RECEITA'
              ? receitas.find(r => r.id === sol.lancamentoOriginalId)
              : despesas.find(d => d.id === sol.lancamentoOriginalId);
            const l2 = sol.dadosPropostos;

            return (
              <div 
                key={sol.id}
                id={`card-solicitacao-${sol.id}`}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden transition-all hover:border-slate-300"
              >
                {/* Cabeçalho do Card */}
                <div className="p-4 bg-slate-50/80 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className={`px-2.5 py-1 rounded-lg text-xs font-extrabold ${
                      sol.tipoLancamento === 'RECEITA' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                    }`}>
                      {sol.tipoLancamento}
                    </span>
                    <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-slate-500" />
                      Congregação: <span className="text-slate-900">{sol.filialId}</span>
                    </div>
                    <span className="text-xs text-slate-400 font-mono">
                      Ref L1: {sol.lancamentoOriginalId}
                    </span>
                  </div>

                  {/* Status Badge */}
                  <div>
                    {isPendente && (
                      <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300 flex items-center gap-1">
                        <Clock className="w-3 h-3 text-amber-600 animate-pulse" />
                        Pendente de Parecer
                      </span>
                    )}
                    {isAprovada && (
                      <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        Homologada
                      </span>
                    )}
                    {isRecusada && (
                      <span className="px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-300 flex items-center gap-1">
                        <XCircle className="w-3 h-3 text-rose-600" />
                        Recusada
                      </span>
                    )}
                  </div>
                </div>

                {/* Conteúdo Principal */}
                <div className="p-5 space-y-4">
                  {/* Quadro Comparativo DE -> PARA */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* DE: Lançamento Original */}
                    <div className="bg-slate-50 rounded-xl p-4 border border-slate-200">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                        Original (L1)
                      </div>
                      <div className="space-y-1.5 text-xs">
                        <div className="flex justify-between">
                          <span className="text-slate-500">Valor:</span>
                          <span className="font-bold text-slate-800">
                            {l1 ? `R$ ${Math.abs(l1.valor).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : 'N/D'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Data:</span>
                          <span className="font-semibold text-slate-700">{l1 ? l1.data : 'N/D'}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Categoria:</span>
                          <span className="font-semibold text-slate-700">{l1 ? l1.categoria : 'N/D'}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Descrição:</span>
                          <span className="text-slate-800 text-[11px]">{l1 ? l1.descricao : 'Lançamento original'}</span>
                        </div>
                      </div>
                    </div>

                    {/* PARA: Proposta Retificada */}
                    <div className="bg-amber-50/50 rounded-xl p-4 border border-amber-200">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800 mb-2 flex items-center gap-1">
                        <ArrowRight className="w-3 h-3 text-amber-600" />
                        Proposta Solicitada (L2)
                      </div>
                      <div className="space-y-1.5 text-xs">
                        <div className="flex justify-between">
                          <span className="text-slate-600">Valor Proposto:</span>
                          <span className="font-extrabold text-amber-900">
                            R$ {Number(l2?.valorTotal || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-600">Competência:</span>
                          <span className="font-semibold text-slate-800">{l2?.dataCompetencia || (l1 ? l1.data : 'N/D')}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-600">Categoria:</span>
                          <span className="font-semibold text-slate-800">{l2?.categoria}</span>
                        </div>
                        <div>
                          <span className="text-slate-600 block">Descrição:</span>
                          <span className="text-slate-900 text-[11px] font-medium">{l2?.descricao}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Justificativa do Solicitante */}
                  <div className="bg-slate-50/60 rounded-xl p-3.5 border border-slate-200/70 text-xs">
                    <div className="flex items-center justify-between text-slate-500 mb-1">
                      <span className="font-semibold flex items-center gap-1">
                        <UserIcon className="w-3.5 h-3.5 text-slate-400" />
                        Solicitado por: <strong className="text-slate-700">{sol.solicitanteNome}</strong> ({sol.solicitanteCargo})
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {new Date(sol.dataSolicitacao).toLocaleDateString('pt-BR')} às {new Date(sol.dataSolicitacao).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <div className="text-slate-800 italic mt-1 bg-white p-2.5 rounded-lg border border-slate-100">
                      "{sol.motivoErro}"
                    </div>
                  </div>

                  {/* Parecer da Sede (se concluído) */}
                  {(isAprovada || isRecusada) && (
                    <div className={`p-3 rounded-xl text-xs border ${
                      isAprovada ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-rose-50 border-rose-200 text-rose-900'
                    }`}>
                      <div className="font-bold flex items-center justify-between mb-1">
                        <span>Parecer da Sede ({sol.analisadoPorNome}):</span>
                        <span className="text-[11px] font-normal text-slate-500">
                          {sol.dataAnalise ? new Date(sol.dataAnalise).toLocaleString('pt-BR') : ''}
                        </span>
                      </div>
                      <p>{isRecusada && sol.motivoRecusa ? `Motivo da Recusa: ${sol.motivoRecusa}` : sol.parecerSede}</p>
                      {isAprovada && sol.lancamentoEstornoId && (
                        <div className="mt-1 text-[11px] font-mono text-emerald-700">
                          Tríade: E1 Estorno ({sol.lancamentoEstornoId}) • L2 Novo ({sol.lancamentoNovoId})
                        </div>
                      )}
                    </div>
                  )}

                  {/* Ações de Decisão (somente para pendentes) */}
                  {isPendente && (
                    <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100">
                      <button
                        type="button"
                        id={`btn-recusar-${sol.id}`}
                        disabled={isEmProcessamento}
                        onClick={() => {
                          setSolicitacaoRecusaModal(sol);
                          setMotivoRecusa('');
                        }}
                        className="px-4 py-2 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <X className="w-3.5 h-3.5" />
                        Recusar com Parecer
                      </button>

                      <button
                        type="button"
                        id={`btn-aprovar-${sol.id}`}
                        disabled={isEmProcessamento}
                        onClick={() => handleAprovar(sol)}
                        className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm transition-colors flex items-center gap-1.5 disabled:opacity-50"
                      >
                        {isEmProcessamento ? (
                          <RotateCcw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Check className="w-3.5 h-3.5" />
                        )}
                        Homologar Retificação (Disparar Tríade)
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal de Recusa com Parecer */}
      {solicitacaoRecusaModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden flex flex-col">
            <div className="px-6 py-4 bg-rose-900 text-white flex items-center justify-between">
              <h3 className="text-base font-bold flex items-center gap-2">
                <XCircle className="w-5 h-5 text-rose-300" />
                Recusar Solicitação de Retificação
              </h3>
              <button
                onClick={() => setSolicitacaoRecusaModal(null)}
                className="text-rose-200 hover:text-white p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-xs text-slate-600">
                Informe o parecer oficial e o motivo pelo qual a retificação da congregação <strong>{solicitacaoRecusaModal.filialId}</strong> está sendo recusada. O lançamento original continuará ativo sem alterações.
              </p>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Motivo Formal da Recusa *
                </label>
                <textarea
                  id="textarea-motivo-recusa"
                  rows={3}
                  value={motivoRecusa}
                  onChange={e => setMotivoRecusa(e.target.value)}
                  placeholder="Ex: Documentação comprobatória insuficiente, divergência na conferência de caixa físico..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-rose-500 focus:border-rose-500 outline-none text-slate-800 resize-none"
                  required
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSolicitacaoRecusaModal(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  id="btn-confirmar-recusa-retificacao"
                  onClick={handleConfirmarRecusa}
                  disabled={!motivoRecusa.trim() || processandoId === solicitacaoRecusaModal.id}
                  className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 rounded-lg shadow-sm flex items-center gap-1.5"
                >
                  Confirmar Recusa
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
