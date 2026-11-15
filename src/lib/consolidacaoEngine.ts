import { Despesa, Filial, Receita } from '../types';
import { listFiliais } from '../mockData';
import {
  isDespesaAtivaParaCalculo,
  isReceitaAtivaParaCalculo,
  round2
} from '../utils/financeiroSegregado';

export function carregarFiliaisSanitizadas(savedJson: string | null): Filial[] {
  if (savedJson) {
    try {
      const parsed = JSON.parse(savedJson);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    } catch (err) {
      console.error('[CONSOLIDACAO_ENGINE_INTEGRITY_ERROR] JSON inválido em st_filiais:', err);
      throw new Error(
        '[CONSOLIDACAO_ENGINE_INTEGRITY_ERROR] Lista de congregações corrompida no armazenamento local.'
      );
    }
  }
  return listFiliais;
}

export function obterUnidadesAtivas(filiais: Filial[] = [], _periodo?: string): Filial[] {
  return (filiais || []).filter(f => f && f.ativa !== false);
}

export function obterCongregacoesAtivas(filiais: Filial[] = [], periodo?: string): Filial[] {
  return obterUnidadesAtivas(filiais, periodo).filter(f => f.id !== 'SEDE' && !f.isSede);
}

export function classificarReceita(
  r: Partial<Receita>
): 'RECEITA_EXTERNA' | 'TRANSFERENCIA_INTERNA' | 'NAO_OPERACIONAL' {
  const cat = (r.categoria || '').toLowerCase();
  const desc = (r.descricao || '').toLowerCase();
  if (
    cat.includes('interunidade') ||
    cat.includes('transferência de custódia') ||
    cat.includes('transferencia de custodia') ||
    cat.includes('repasse recebido') ||
    cat === 'repasse institucional' ||
    cat === 'transferência da sede' ||
    cat === 'transferencia da sede' ||
    desc.includes('repasse institucional') ||
    desc.includes('suprimento institucional')
  ) {
    return 'TRANSFERENCIA_INTERNA';
  }
  if (cat.includes('saldo transportado') || cat.includes('marco zero')) {
    return 'NAO_OPERACIONAL';
  }
  return 'RECEITA_EXTERNA';
}

export function classificarDespesa(
  d: Partial<Despesa>
): 'DESPESA_EXTERNA' | 'TRANSFERENCIA_INTERNA' | 'NAO_OPERACIONAL' {
  const cat = (d.categoria || '').toLowerCase();
  const sub = (d.subcategoria || '').toLowerCase();
  const desc = (d.descricao || '').toLowerCase();
  if (
    cat.includes('repasse') ||
    cat.includes('emergencial') ||
    cat.includes('transferência entre unidades') ||
    cat.includes('transferência de custódia') ||
    sub.includes('repasse') ||
    sub.includes('emergencial') ||
    desc.includes('repasse à sede') ||
    desc.includes('repasse a sede') ||
    desc.includes('repasse institucional') ||
    desc.includes('transferência emergencial')
  ) {
    return 'TRANSFERENCIA_INTERNA';
  }
  return 'DESPESA_EXTERNA';
}

export function filtrarTransacoesConsolidadas(params: {
  receitas: Receita[];
  despesas: Despesa[];
  isConsolidadoCampo: boolean;
}): {
  receitasValidas: Receita[];
  despesasValidas: Despesa[];
  repassesNeutralizados: number;
} {
  const receitasAtivas = (params.receitas || []).filter(r => r && isReceitaAtivaParaCalculo(r));
  const despesasAtivas = (params.despesas || []).filter(d => d && isDespesaAtivaParaCalculo(d));

  if (!params.isConsolidadoCampo) {
    return {
      receitasValidas: receitasAtivas,
      despesasValidas: despesasAtivas,
      repassesNeutralizados: 0
    };
  }

  let repassesNeutralizados = 0;
  const receitasValidas = receitasAtivas.filter(r => {
    if (classificarReceita(r) === 'RECEITA_EXTERNA') return true;
    repassesNeutralizados += Number(r.valor) || 0;
    return false;
  });

  const despesasValidas = despesasAtivas.filter(d => {
    if (classificarDespesa(d) === 'DESPESA_EXTERNA') return true;
    return false;
  });

  return {
    receitasValidas,
    despesasValidas,
    repassesNeutralizados: round2(repassesNeutralizados)
  };
}

export function calcularConsolidacaoCampo(params: {
  receitas: Receita[];
  despesas: Despesa[];
  periodo?: string;
}): {
  totalReceitasExternas: number;
  totalDespesasExternas: number;
  saldoConsolidadoExterno: number;
  repassesEliminados: number;
} {
  const { periodo } = params;
  const receitasPeriodo = periodo
    ? (params.receitas || []).filter(r => (r.data || '').startsWith(periodo))
    : params.receitas || [];
  const despesasPeriodo = periodo
    ? (params.despesas || []).filter(d => (d.data || '').startsWith(periodo))
    : params.despesas || [];

  const { receitasValidas, despesasValidas, repassesNeutralizados } = filtrarTransacoesConsolidadas({
    receitas: receitasPeriodo,
    despesas: despesasPeriodo,
    isConsolidadoCampo: true
  });

  const totalReceitasExternas = round2(
    receitasValidas.reduce((acc, r) => acc + (Number(r.valor) || 0), 0)
  );
  const totalDespesasExternas = round2(
    despesasValidas.reduce((acc, d) => acc + (Number(d.valor) || 0), 0)
  );

  return {
    totalReceitasExternas,
    totalDespesasExternas,
    saldoConsolidadoExterno: round2(totalReceitasExternas - totalDespesasExternas),
    repassesEliminados: repassesNeutralizados
  };
}
