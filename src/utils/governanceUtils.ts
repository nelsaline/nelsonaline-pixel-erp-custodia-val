import { PrestacaoContas } from '../types';

export function getSituacaoPrestacao(p: PrestacaoContas): string {
  if (p.situacao) return p.situacao;
  if (p.status === 'Aprovado') return 'Homologada pela Sede';
  if (p.status === 'Rejeitado') return 'Rejeitada / Devolvida';
  if (p.vistoDirigenteLocal || p.governancaDirigente?.cienciaStatus === 'Ciência Concedida') {
    return 'Homologada pelo Dirigente';
  }
  return 'Em análise';
}
