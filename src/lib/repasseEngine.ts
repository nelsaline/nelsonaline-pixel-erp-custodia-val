import {
  Receita,
  Despesa,
  ContaPagar,
  Filial,
  RegraRepasseFilial,
  RepasseCalculoResult,
  StatusRepasse,
  ExcecaoRepasse
} from '../types';
import { obterCompetenciaDespesa } from '../utils/dateUtils';
import {
  isDespesaAtivaParaCalculo,
  isReceitaAtivaParaCalculo,
  validarAutorizacaoIsencaoRepasse
} from '../utils/financeiroSegregado';

export function somarConsumosCreditoCompetencia(
  movimentacoes: Array<{ tipo: string; competenciaAfetada: string; valor: number }> = [],
  competencia: string
): number {
  const totalCentavos = movimentacoes
    .filter(
      m =>
        m &&
        m.competenciaAfetada === competencia &&
        (m.tipo === 'CONSUMO' || m.tipo === 'ESTORNO_CONSUMO')
    )
    .reduce((sum, m) => {
      const centavos = Math.max(0, Math.round((Number(m.valor) || 0) * 100));
      return sum + (m.tipo === 'CONSUMO' ? centavos : -centavos);
    }, 0);
  return Math.max(0, totalCentavos) / 100;
}

export function isRepasseLiquidado(status?: StatusRepasse): boolean {
  return status === 'QUITADO' || status === 'CREDITO_ANTECIPADO' || status === 'LIQUIDADO';
}

export const CATEGORIAS_ELEGIVEIS_REPASSE: Record<string, boolean> = {
  Dízimos: true,
  Ofertas: true,
  'Oferta Alçada': true,
  'Doações Especiais': false,
  Campanhas: false,
  Eventos: false,
  'Outras Receitas': false,
  'Entrada Interunidade': false,
  'Saldo Transportado': false,
  'Transferência de Custódia': false,
  'Transferencia de Custodia': false
};

export function isReceitaElegivelRepasse(receita: Partial<Receita>): boolean {
  if (!isReceitaAtivaParaCalculo(receita)) return false;

  // Hardening Frente 1: isenção excepcional só reduz base de repasse se validada por Sede
  if (receita.isIsentaRepasse) {
    const authActor =
      receita.isencaoAutorizadaPorUid || receita.isencaoAutorizadaPor
        ? {
            id: receita.isencaoAutorizadaPorUid || '',
            name: receita.isencaoAutorizadaPor || '',
            email: '',
            role: (receita.isencaoAutorizadaPorRole || 'TESOUREIRO') as any,
            filialId: 'SEDE'
          }
        : undefined;
    const valid = validarAutorizacaoIsencaoRepasse(receita, authActor);
    if (valid.autorizada) return false;
  }

  if (receita.categoria === 'Entrada Interunidade') return false;
  if (receita.categoria === 'Saldo Transportado') return false;

  if (receita.subcategoria) {
    const subLower = receita.subcategoria.toLowerCase();
    if (
      subLower.includes('constru') ||
      subLower.includes('reform') ||
      subLower.includes('miss') ||
      subLower.includes('social') ||
      subLower.includes('mocidade') ||
      subLower.includes('jovens') ||
      subLower.includes('umadbras') ||
      subLower.includes('senhora') ||
      subLower.includes('cibe') ||
      subLower.includes('infantil') ||
      subLower.includes('kids') ||
      subLower.includes('varões') ||
      subLower.includes('varoes') ||
      subLower.includes('uvadbras') ||
      subLower.includes('ebd') ||
      subLower.includes('escola b')
    ) {
      return false;
    }
  }

  if (receita.categoria && CATEGORIAS_ELEGIVEIS_REPASSE[receita.categoria] !== undefined) {
    return CATEGORIAS_ELEGIVEIS_REPASSE[receita.categoria];
  }

  const descLower = (receita.descricao || '').toLowerCase();
  if (
    descLower.includes('obra') ||
    descLower.includes('construcao') ||
    descLower.includes('reforma') ||
    descLower.includes('missao') ||
    descLower.includes('social')
  ) {
    return false;
  }

  return true;
}

export function isDespesaRepasseSede(despesa: Despesa): boolean {
  if (!isDespesaAtivaParaCalculo(despesa)) return false;

  const cat = (despesa.categoria || '').trim().toLowerCase();
  const subcat = (despesa.subcategoria || '').trim().toLowerCase();
  const desc = (despesa.descricao || '').trim().toLowerCase();

  if (cat.includes('emergencial') || subcat.includes('emergencial') || desc.includes('emergencial')) {
    return false;
  }

  return (
    cat === 'repasse institucional à sede' ||
    cat === 'repasse institucional a sede' ||
    cat === 'repasse institucional' ||
    cat === 'repasse sede' ||
    cat === 'repasse à sede' ||
    cat === 'repasse a sede' ||
    cat === 'repasse' ||
    cat === 'dízimo da congregação' ||
    cat === 'dizimo da congregacao' ||
    cat.includes('repasse institucional') ||
    subcat.includes('repasse institucional') ||
    subcat.includes('repasse 30%') ||
    desc.includes('repasse à sede') ||
    desc.includes('repasse a sede') ||
    desc.includes('repasse institucional') ||
    desc.includes('repasse regimental') ||
    desc.includes('repasse 30%') ||
    desc.includes('dizimo filial')
  );
}

export function isDespesaAdiantamentoRepasse(despesa: Despesa): boolean {
  if (!despesa || !isDespesaAtivaParaCalculo(despesa)) return false;
  if (despesa.isAdiantamentoRepasse === true || despesa.tipoRepasse === 'ADIANTAMENTO') return true;

  const subcat = (despesa.subcategoria || '').trim().toLowerCase();
  const desc = (despesa.descricao || '').trim().toLowerCase();

  return (
    subcat === 'adiantamento de quota regimental' ||
    subcat.includes('adiantamento de quota') ||
    (subcat.includes('adiantamento') && subcat.includes('repasse')) ||
    (desc.includes('adiantamento de repasse') && !desc.includes('estorno'))
  );
}

export function getRegraRepasseVigente(
  filial: Filial,
  competencia: string,
  regrasCadastradas?: RegraRepasseFilial[],
  excecoesCadastradas?: ExcecaoRepasse[]
): RegraRepasseFilial {
  if (filial.isSede || filial.id === 'SEDE') {
    return {
      filialId: filial.id,
      aliquota: 0,
      percentual: 0,
      isento: true,
      isenta: true,
      motivoExcepcional: 'Igreja Sede do Campo (Unidade Arrecadadora Central)',
      autorizadoPor: 'Estatuto IEAD Brás PB',
      vigenciaInicio: '2000-01-01'
    };
  }

  if (excecoesCadastradas && excecoesCadastradas.length > 0) {
    const excecaoValida = excecoesCadastradas.find(e => {
      const targetId = e.igrejaId || e.filialId;
      if (targetId !== filial.id) return false;
      if (e.status && e.status !== 'AUTORIZADA') return false;
      // Fail-closed: exige autorizador válido da Sede e referência documental
      const role = e.autorizadoPorRole;
      const isSedeAuth = role === 'PASTOR' || role === 'TESOUREIRO' || role === 'SEGUNDO_TESOUREIRO' || role === 'ADMIN';
      if (role && !isSedeAuth) return false;
      const hasDoc = Boolean((e.documentoRef || e.atoAutorizativo || '').trim());
      if (!e.autorizadoPor?.trim() || !hasDoc) return false;

      if (e.mesReferencia) {
        return e.mesReferencia === competencia;
      }
      const inicioOk = !e.competenciaInicio || e.competenciaInicio <= competencia;
      const fimOk = !e.competenciaFim || e.competenciaFim >= competencia;
      return inicioOk && fimOk;
    });

    if (excecaoValida) {
      const aliq = excecaoValida.aliquotaExcepcional ?? excecaoValida.percentualEspecial ?? (excecaoValida.isento ? 0 : 30);
      return {
        filialId: filial.id,
        aliquota: aliq,
        percentual: aliq,
        isento: aliq === 0,
        isenta: aliq === 0,
        motivoExcepcional: excecaoValida.motivoExcepcional || excecaoValida.motivo,
        atoAutorizativo: excecaoValida.atoAutorizativo || excecaoValida.documentoRef,
        autorizadoPor: excecaoValida.autorizadoPorNome || excecaoValida.autorizadoPor,
        vigenciaInicio: excecaoValida.competenciaInicio ? `${excecaoValida.competenciaInicio}-01` : undefined,
        vigenciaFim: excecaoValida.competenciaFim ? `${excecaoValida.competenciaFim}-28` : undefined
      };
    }
  }

  if (regrasCadastradas && regrasCadastradas.length > 0) {
    const dataRef = `${competencia}-15`;
    const regraEncontrada = regrasCadastradas.find(r => {
      if (r.filialId && r.filialId !== filial.id) return false;
      const inicioOk = !r.vigenciaInicio || r.vigenciaInicio <= dataRef;
      const fimOk = !r.vigenciaFim || r.vigenciaFim >= dataRef;
      return inicioOk && fimOk;
    });

    if (regraEncontrada) {
      const aliq = regraEncontrada.aliquota ?? regraEncontrada.percentual ?? 30;
      return {
        ...regraEncontrada,
        aliquota: aliq,
        percentual: aliq,
        isento: regraEncontrada.isento ?? regraEncontrada.isenta ?? aliq === 0
      };
    }
  }

  return {
    filialId: filial.id,
    aliquota: 30,
    percentual: 30,
    isento: false,
    isenta: false,
    autorizadoPor: 'Estatuto Regimental AD Brás PB',
    vigenciaInicio: '2026-01-01'
  };
}

export function calcularRepasseInstitucional(params: {
  filial: Filial;
  competencia: string;
  receitas?: Receita[];
  despesas?: Despesa[];
  contasPagar?: ContaPagar[];
  saldoFinanceiroAtual?: number;
  creditoAnterior?: number;
  movimentacoesCredito?: Array<{ tipo: string; competenciaAfetada: string; valor: number }>;
  regrasCadastradas?: RegraRepasseFilial[];
  excecoesCadastradas?: ExcecaoRepasse[];
}): RepasseCalculoResult {
  const {
    filial,
    competencia,
    receitas = [],
    despesas = [],
    contasPagar = [],
    creditoAnterior = 0,
    regrasCadastradas,
    excecoesCadastradas
  } = params;

  const safeReceitas = Array.isArray(receitas) ? receitas : [];
  const safeDespesas = Array.isArray(despesas) ? despesas : [];
  const safeContasPagar = Array.isArray(contasPagar) ? contasPagar : [];

  const receitasMes = safeReceitas.filter(
    r => r && r.filialId === filial.id && (r.data || '').startsWith(competencia) && isReceitaAtivaParaCalculo(r)
  );

  const despesasMes = safeDespesas.filter(
    d => d && d.filialId === filial.id && (d.data || '').startsWith(competencia) && isDespesaAtivaParaCalculo(d)
  );

  const contasPagarPendentesMes = safeContasPagar.filter(
    c => c && c.filialId === filial.id && c.situacao === 'Pendente'
  );

  let totalReceitasBrutas = 0;
  let baseElegivelRepasse = 0;
  let totalReceitasIsentas = 0;

  for (const rec of receitasMes) {
    const val = Number(rec.valor) || 0;
    totalReceitasBrutas += val;
    if (isReceitaElegivelRepasse(rec)) {
      baseElegivelRepasse += val;
    } else {
      totalReceitasIsentas += val;
    }
  }

  const regra = getRegraRepasseVigente(filial, competencia, regrasCadastradas, excecoesCadastradas);
  const aliquotaAplicada = regra.isento ? 0 : (regra.aliquota ?? regra.percentual ?? 30);

  const repasseConstituido = Math.round(baseElegivelRepasse * (aliquotaAplicada / 100) * 100) / 100;
  const creditoAnteriorCompensado = Math.min(repasseConstituido, Math.max(0, creditoAnterior));
  const repasseDevidoLiquido = Math.max(
    0,
    Math.round((repasseConstituido - creditoAnteriorCompensado) * 100) / 100
  );

  let repasseJaPago = 0;
  for (const desp of safeDespesas) {
    if (
      desp &&
      desp.filialId === filial.id &&
      isDespesaAtivaParaCalculo(desp) &&
      isDespesaRepasseSede(desp) &&
      !isDespesaAdiantamentoRepasse(desp)
    ) {
      if (obterCompetenciaDespesa(desp) === competencia) {
        repasseJaPago += Number(desp.valor) || 0;
      }
    }
  }
  repasseJaPago = Math.round(repasseJaPago * 100) / 100;
  const creditoCompensadoNoMes = somarConsumosCreditoCompetencia(
    params.movimentacoesCredito || [],
    competencia
  );
  const repasseLiquidadoTotal = Math.round((repasseJaPago + creditoCompensadoNoMes) * 100) / 100;

  let repasseAPagar = 0;
  let saldoCredorGerado = 0;

  if (regra.isento || aliquotaAplicada === 0) {
    repasseAPagar = 0;
    saldoCredorGerado = repasseLiquidadoTotal;
  } else if (repasseLiquidadoTotal >= repasseDevidoLiquido) {
    repasseAPagar = 0;
    saldoCredorGerado = Math.round((repasseLiquidadoTotal - repasseDevidoLiquido) * 100) / 100;
  } else {
    repasseAPagar = Math.round((repasseDevidoLiquido - repasseLiquidadoTotal) * 100) / 100;
    saldoCredorGerado = 0;
  }

  let status: StatusRepasse = 'PENDENTE';
  if (regra.isento || aliquotaAplicada === 0) {
    status = 'ISENTO';
  } else if (saldoCredorGerado > 0) {
    status = 'CREDITO_ANTECIPADO';
  } else if (repasseAPagar === 0) {
    status = 'QUITADO';
  } else if (repasseLiquidadoTotal > 0 && repasseAPagar > 0) {
    status = 'PARCIALMENTE_PAGO';
  }

  const totalDespesasMes = despesasMes.reduce((s, d) => s + (Number(d.valor) || 0), 0);
  const saldoFinanceiroCaixaEBancos =
    params.saldoFinanceiroAtual !== undefined
      ? params.saldoFinanceiroAtual
      : Math.round((totalReceitasBrutas - totalDespesasMes) * 100) / 100;

  const totalContasPagar = contasPagarPendentesMes.reduce((s, c) => s + (Number(c.valor) || 0), 0);
  const disponivelReal = Math.round((saldoFinanceiroCaixaEBancos - totalContasPagar - repasseAPagar) * 100) / 100;

  return {
    competencia,
    filialId: filial.id,
    totalReceitasBrutas,
    baseCalculo: baseElegivelRepasse,
    baseElegivelRepasse,
    receitasIsentas: totalReceitasIsentas,
    totalReceitasIsentas,
    percentualRepasse: aliquotaAplicada,
    aliquotaAplicada,
    isento: Boolean(regra.isento || aliquotaAplicada === 0),
    motivoIsencao: regra.motivoExcepcional,
    atoAutorizativo: regra.atoAutorizativo,
    repasseConstituido,
    repasseDevidoBruto: repasseConstituido,
    creditoAnteriorCompensado,
    creditoAdiantamentoDisponivel: creditoAnterior,
    creditoAplicado: creditoAnteriorCompensado,
    repasseDevidoLiquido,
    repasseJaPago,
    creditoCompensadoNoMes,
    repasseJaCompensado: repasseLiquidadoTotal,
    repasseLiquidadoTotal,
    repasseAPagar,
    repasseLiquidoAPagar: repasseAPagar,
    saldoCredorGerado,
    repasseQuitado: repasseAPagar === 0,
    status,
    statusRepasse: status,
    saldoFinanceiroCaixaEBancos,
    contasPagarPendentes: totalContasPagar,
    disponivelReal,
    alertaCaixaComprometido: disponivelReal < 0,
    deficitDisponibilidade: disponivelReal < 0 ? Math.abs(disponivelReal) : 0
  };
}
