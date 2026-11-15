import { SolicitacaoRetificacao, User } from '../types';
import { databaseService } from './databaseService';
import { isSedeTreasuryUser } from './permissions';

export function isAprovadorCentralAutorizado(user?: Partial<User> | null): boolean {
  if (!user) return false;
  return isSedeTreasuryUser(user as User);
}

export async function processarAprovacaoRetificacao(
  solicitacaoId: string,
  aprovador: { id: string; nome: string; cargo?: string; role?: string },
  parecerSede?: string
): Promise<{
  solicitacao: SolicitacaoRetificacao;
  lancamentoEstorno: { id: string };
  lancamentoNovo?: { id: string };
}> {
  const actor = await databaseService.getUsuarioByAuthUid(aprovador.id);
  const effectiveActor: User = actor || {
    id: aprovador.id,
    name: aprovador.nome,
    email: '',
    role: (aprovador.role as any) || 'TESOUREIRO',
    filialId: 'SEDE'
  };

  if (!isSedeTreasuryUser(effectiveActor)) {
    throw new Error(
      'Acesso negado (RBAC Sede): apenas 1º ou 2º Tesoureiro da Sede pode homologar solicitações de retificação.'
    );
  }

  const solicitacoes = await databaseService.getSolicitacoesRetificacao();
  const alvo = solicitacoes.find(s => s.id === solicitacaoId);
  if (!alvo) {
    throw new Error('Solicitação de retificação não encontrada.');
  }
  if (alvo.status !== 'PENDENTE') {
    throw new Error(`Solicitação ${solicitacaoId} já foi processada (${alvo.status}).`);
  }

  const dp = alvo.dadosPropostos || {};
  const valorSub = dp.valor ?? dp.valorTotal;
  const dataSub = dp.data ?? dp.dataCompetencia;

  let estornoId = '';
  let novoId: string | undefined;

  if (alvo.tipoLancamento === 'RECEITA') {
    const res = await databaseService.retificarReceita(
      alvo.lancamentoOriginalId,
      alvo.motivoErro,
      effectiveActor.name,
      valorSub
        ? {
            valor: valorSub,
            data: dataSub,
            categoria: dp.categoria,
            descricao: dp.descricao,
            formaPagamento: dp.formaPagamento,
            meioFinanceiro: dp.meioFinanceiro
          }
        : undefined,
      effectiveActor
    );
    estornoId = `est_${res.original.id}`;
    novoId = res.substituta?.id;
  } else {
    const res = await databaseService.retificarDespesa(
      alvo.lancamentoOriginalId,
      alvo.motivoErro,
      effectiveActor.name,
      valorSub
        ? {
            valor: valorSub,
            data: dataSub,
            categoria: dp.categoria,
            descricao: dp.descricao,
            formaPagamento: dp.formaPagamento,
            meioFinanceiro: dp.meioFinanceiro
          }
        : undefined,
      effectiveActor
    );
    estornoId = res.estorno.id;
    novoId = res.substituta?.id;
  }

  const atualizado: SolicitacaoRetificacao = {
    ...alvo,
    status: 'APROVADA',
    parecerSede: parecerSede || 'Homologado pela Tesouraria Geral da Sede.',
    analisadoPorId: effectiveActor.id,
    analisadoPorNome: effectiveActor.name,
    analisadoPorCargo: aprovador.cargo || effectiveActor.role,
    dataAnalise: new Date().toISOString(),
    lancamentoEstornoId: estornoId,
    lancamentoNovoId: novoId
  };

  await databaseService.updateSolicitacaoRetificacao(solicitacaoId, atualizado);

  return {
    solicitacao: atualizado,
    lancamentoEstorno: { id: estornoId },
    lancamentoNovo: novoId ? { id: novoId } : undefined
  };
}

export async function processarRecusaRetificacao(
  solicitacaoId: string,
  aprovador: { id: string; nome: string; cargo?: string; role?: string },
  motivoRecusa: string,
  parecerSede?: string
): Promise<SolicitacaoRetificacao> {
  const actor = await databaseService.getUsuarioByAuthUid(aprovador.id);
  const effectiveActor: User = actor || {
    id: aprovador.id,
    name: aprovador.nome,
    email: '',
    role: (aprovador.role as any) || 'TESOUREIRO',
    filialId: 'SEDE'
  };

  if (!isSedeTreasuryUser(effectiveActor)) {
    throw new Error(
      'Acesso negado (RBAC Sede): apenas 1º ou 2º Tesoureiro da Sede pode recusar solicitações de retificação.'
    );
  }

  const solicitacoes = await databaseService.getSolicitacoesRetificacao();
  const alvo = solicitacoes.find(s => s.id === solicitacaoId);
  if (!alvo) {
    throw new Error('Solicitação de retificação não encontrada.');
  }

  const atualizado: SolicitacaoRetificacao = {
    ...alvo,
    status: 'RECUSADA',
    motivoRecusa: motivoRecusa.trim(),
    parecerSede: parecerSede || motivoRecusa.trim(),
    analisadoPorId: effectiveActor.id,
    analisadoPorNome: effectiveActor.name,
    analisadoPorCargo: aprovador.cargo || effectiveActor.role,
    dataAnalise: new Date().toISOString()
  };

  await databaseService.updateSolicitacaoRetificacao(solicitacaoId, atualizado);
  await databaseService.addAuditoriaLog({
    usuario: effectiveActor.name,
    role: effectiveActor.role,
    data: new Date().toISOString().split('T')[0],
    hora: new Date().toLocaleTimeString('pt-BR'),
    ip: '127.0.0.1',
    filial_id: alvo.filialId,
    acao: `[RETIFICAÇÃO RECUSADA] Solicitação ${solicitacaoId} recusada por ${effectiveActor.name}. Motivo: ${motivoRecusa}`
  });

  return atualizado;
}
