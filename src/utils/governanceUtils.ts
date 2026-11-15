import { PrestacaoContas } from '../types';

export function getSituacaoPrestacao(p: PrestacaoContas): string {
  if (p.situacao) return p.situacao;
  if (p.status === 'Aprovado' || p.status === 'Homologada') return 'Homologada pela Sede';
  if (p.status === 'Rejeitado') return 'Rejeitada / Devolvida';
  if (p.vistoDirigenteLocal || p.governancaDirigente?.cienciaStatus === 'Ciência Concedida') {
    return 'Homologada pelo Dirigente';
  }
  return 'Em análise';
}

export function generateNumeroHomologacao(filialId: string, mesReferencia: string, versao = 1): string {
  const cleanComp = (mesReferencia || '').replace(/[^0-9]/g, '');
  const unitCode = (filialId || 'SEDE').replace(/[^A-Za-z0-9]/g, '').slice(0, 10).toUpperCase();
  return `HOM-${unitCode}-${cleanComp}-V${versao}`;
}

export async function generateHashSHA256(payload: unknown): Promise<string> {
  const raw = typeof payload === 'string' ? payload : JSON.stringify(payload);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(raw);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
  }
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`.toUpperCase();
}

export async function verifyHashSHA256(payload: unknown, expectedHash?: string): Promise<boolean> {
  if (!expectedHash) return false;
  const computed = await generateHashSHA256(payload);
  return computed === expectedHash.toUpperCase();
}

export function formatShortHash(hash?: string): string {
  if (!hash) return '—';
  const clean = hash.trim();
  if (clean.length <= 16) return clean;
  return `${clean.slice(0, 8)}…${clean.slice(-6)}`;
}

export function calculateIndiceGovernancaCampo(params: {
  totalCongregacoes: number;
  prestacoesMes: PrestacaoContas[];
}): {
  indiceGeral: number;
  percentualHomologadas: number;
  percentualCienciaDirigente: number;
  homologadasCount: number;
  cienciaCount: number;
} {
  const total = Math.max(1, params.totalCongregacoes);
  const homologadasCount = params.prestacoesMes.filter(
    p => p.status === 'Aprovado' || p.status === 'Homologada' || p.situacao === 'Homologada pela Sede'
  ).length;
  const cienciaCount = params.prestacoesMes.filter(
    p => p.vistoDirigenteLocal || p.governancaDirigente?.cienciaStatus === 'Ciência Concedida'
  ).length;

  const percentualHomologadas = Math.min(100, Math.round((homologadasCount / total) * 100));
  const percentualCienciaDirigente = Math.min(100, Math.round((cienciaCount / total) * 100));
  const indiceGeral = Math.round(percentualHomologadas * 0.7 + percentualCienciaDirigente * 0.3);

  return {
    indiceGeral,
    percentualHomologadas,
    percentualCienciaDirigente,
    homologadasCount,
    cienciaCount
  };
}
