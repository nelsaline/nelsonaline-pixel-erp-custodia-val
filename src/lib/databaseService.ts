import { supabase, isSupabaseConfigured } from './supabase';
import {
  Receita,
  Despesa,
  ContaPagar,
  Dizimista,
  PrestacaoContas,
  AuditoriaLog,
  OrcamentoAnual,
  TransacaoBancaria,
  Patrimonio,
  Filial,
  User,
  UserRole,
  AberturaFinanceiraUnidade,
  TransferenciaCustodia,
  SessaoApuracaoCulto,
  SaldoInicialCertificado,
  ConviteInstitucional,
  MovimentacaoCustodia,
  FechamentoCulto,
  SolicitacaoRetificacao,
  RepasseInstitucionalRecebido,
  ExcecaoRepasse,
  TransferenciaEmergencialSede,
  FechamentoFinanceiroUnidade,
  PatrimonioFoto,
  InventarioAnual,
  ComprovanteEstado,
  ComprovanteTipo,
  MeioFinanceiro
} from '../types';
import {
  initialReceitas,
  initialDespesas,
  initialContasPagar,
  initialDizimistas,
  initialPrestacoes,
  initialAuditoriaLogs,
  initialOrcamentos,
  initialTransacoesBancarias,
  initialPatrimonios,
  initialAberturas,
  listFiliais,
  listUsers
} from '../mockData';
import {
  calcularPosicaoFinanceiraSegregada,
  gerarAberturaTransporteMensal,
  gerarHashSnapshotDeterministico,
  isCompetenciaFechada,
  sugerirMeioFinanceiro,
  validarAutorizacaoIsencaoRepasse,
  validarCertificadoAbertura
} from '../utils/financeiroSegregado';
import {
  getStoredStrict,
  resetSafeMemoryStorage,
  setStoredStrict
} from '../utils/safeStorage';
import {
  can,
  canAccessFilialData,
  canDarCienciaDirigente,
  canDevolverPrestacao,
  canHomologarPrestacao,
  canSubmeterPrestacao,
  isSedeTreasuryUser,
  Permission
} from './permissions';

void supabase;
void isSupabaseConfigured;

type Listener = () => void;
const listeners: Set<Listener> = new Set();

export function subscribeToDatabaseChanges(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function notifySubscribers(): void {
  listeners.forEach(l => {
    try {
      l();
    } catch (e) {
      console.error('Erro em subscriber:', e);
    }
  });
}

export function resetLocalStoreForTests(): void {
  resetSafeMemoryStorage();
}

function isProductionRuntime(): boolean {
  const viteProd = typeof import.meta !== 'undefined' && Boolean((import.meta as any).env?.PROD);
  const nodeProd =
    typeof process !== 'undefined' &&
    (process.env?.NODE_ENV === 'production' ||
      process.env?.PROD === 'true' ||
      process.env?.VERCEL_ENV === 'production');
  return viteProd || nodeProd;
}

function getStored<T>(key: string, fallback: T, isCriticalFinancial = false): T {
  return getStoredStrict<T>(key, {
    labFallback: fallback,
    isCriticalFinancial,
    isProduction: isProductionRuntime()
  });
}

function setStored<T>(key: string, value: T): void {
  setStoredStrict(key, value);
  notifySubscribers();
}

export const safeStorage = {
  getItem(key: string): string | null {
    try {
      const val = getStoredStrict<unknown>(key, {
        labFallback: null,
        isCriticalFinancial: false,
        isProduction: isProductionRuntime()
      });
      if (val === null || val === undefined) return null;
      return typeof val === 'string' ? val : JSON.stringify(val);
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string): void {
    try {
      const parsed = JSON.parse(value);
      setStoredStrict(key, parsed);
    } catch {
      setStoredStrict(key, value);
    }
  },
  removeItem(key: string): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
    }
  }
};

const PREVIEW_SANDBOX_ALLOWLIST = new Set([
  'nelson.aline@gmail.com',
  'marcos.presidente@igreja.org',
  'tesoureiro.sede@adbras.org.br',
  'adbrasparaibatesourariasede@gmail.com',
  'tesouraria2.sede@adbras.org.br',
  'alineroberta1975@gmail.com',
  'tesoureiro2.f10@adbras.org.br',
  'olhosdelincese@gmail.com'
]);

function hashCredential(password: string, email: string): string {
  const input = `ADBRAS_PB::${email.trim().toLowerCase()}::${password}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= (ch + i) & 0xff;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `CRED-${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

function getCredentialsMap(): Record<string, string> {
  const stored = getStored<Record<string, string> | null>('st_user_credentials', null);
  return stored && typeof stored === 'object' ? stored : {};
}

export function sanitizeUserPublic(u: User & { password?: string }): User {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    filialId: u.filialId,
    ativo: u.ativo !== false
  };
}

export const databaseService = {
  // RECEITAS
  async getReceitas(requester?: User): Promise<Receita[]> {
    const all = getStored<Receita[]>('st_receitas', initialReceitas, true);
    if (requester && requester.filialId !== 'SEDE') {
      return all.filter(r => r.filialId === requester.filialId);
    }
    return all;
  },
  async addReceita(rec: Omit<Receita, 'id' | 'criadoEm'>, actor?: User): Promise<Receita> {
    if (actor) {
      if (!can(actor, Permission.LANCAR_RECEITA)) {
        throw new Error('Acesso negado: perfil atual não possui permissão para lançar receitas.');
      }
      if (!canAccessFilialData(actor, rec.filialId)) {
        throw new Error('Acesso negado: operação restrita à própria congregação.');
      }
    }
    if (!rec.data || !/^\d{4}-\d{2}-\d{2}$/.test(rec.data)) {
      throw new Error('Data inválida: formato YYYY-MM-DD obrigatório.');
    }
    const compRec = (rec as any).competenciaContabil;
    if (compRec && compRec !== rec.data.slice(0, 7)) {
      throw new Error(`Competência contábil (${compRec}) diverge da data do lançamento (${rec.data.slice(0, 7)}).`);
    }
    const mes = rec.data.slice(0, 7);
    const [closed, prestacoes] = await Promise.all([
      this.getPeriodosEncerrados(rec.filialId),
      this.getPrestacoes()
    ]);
    if (isCompetenciaFechada(mes, rec.filialId, closed, prestacoes)) {
      throw new Error(
        `Competência ${mes} já está encerrada/homologada pela Sede para ${rec.filialId}. Lançamento bloqueado.`
      );
    }

    const list = await this.getReceitas();
    let isIsentaRepasse = Boolean(rec.isIsentaRepasse);
    let isencaoAutorizadaPor: string | undefined = undefined;
    let isencaoAutorizadaPorUid: string | undefined = undefined;
    let isencaoAutorizadaPorRole: UserRole | undefined = undefined;
    let motivoIsencao: string | undefined = undefined;
    let documentoRefIsencao: string | undefined = undefined;

    if (isIsentaRepasse) {
      const checkIsencao = validarAutorizacaoIsencaoRepasse(rec, actor);
      if (!checkIsencao.autorizada || !actor) {
        const motivoRecusa =
          checkIsencao.motivoRecusa || 'Governança institucional de isenção não comprovada.';
        await this.addAuditoriaLog({
          usuario: actor?.name || rec.criadoPor || 'Sistema',
          role: actor?.role || 'UNKNOWN',
          data: new Date().toISOString().split('T')[0],
          hora: new Date().toLocaleTimeString('pt-BR'),
          ip: '127.0.0.1',
          filial_id: rec.filialId,
          acao: `[BLOQUEIO ISENÇÃO REPASSE] Tentativa não autorizada de isenção em receita (${rec.categoria} - R$ ${Number(rec.valor).toFixed(2)}) rejeitada (fail-closed): ${motivoRecusa}`
        });
        throw new Error(`Isenção de repasse rejeitada: ${motivoRecusa}`);
      }

      // Carimbo derivado estritamente da sessão autenticada (nunca do payload do cliente)
      isencaoAutorizadaPor = actor.name;
      isencaoAutorizadaPorUid = actor.id;
      isencaoAutorizadaPorRole = actor.role;
      motivoIsencao = rec.motivoIsencao?.trim();
      documentoRefIsencao = rec.documentoRefIsencao?.trim();
    }

    const meioResolvido = rec.meioFinanceiro || sugerirMeioFinanceiro(rec.formaPagamento);
    const created: Receita = {
      ...rec,
      meioFinanceiro: meioResolvido,
      isIsentaRepasse,
      isencaoAutorizadaPor,
      isencaoAutorizadaPorUid,
      isencaoAutorizadaPorRole,
      motivoIsencao,
      documentoRefIsencao,
      id: `rec_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      criadoEm: new Date().toISOString()
    };
    setStored('st_receitas', [created, ...list]);

    if (isIsentaRepasse) {
      await this.addAuditoriaLog({
        usuario: isencaoAutorizadaPor || actor?.name || 'Tesouraria Sede',
        role: isencaoAutorizadaPorRole || actor?.role || 'TESOUREIRO',
        data: new Date().toISOString().split('T')[0],
        hora: new Date().toLocaleTimeString('pt-BR'),
        ip: '127.0.0.1',
        filial_id: rec.filialId,
        acao: `[ISENÇÃO REPASSE AUTORIZADA] Receita ${created.id} (${rec.categoria} - R$ ${Number(rec.valor).toFixed(2)}) isentada por ${isencaoAutorizadaPor} (${isencaoAutorizadaPorUid}). Doc: ${documentoRefIsencao} | Motivo: ${motivoIsencao}`
      });
    }

    return created;
  },
  async updateReceita(id: string, updates: Partial<Receita>, actor?: User): Promise<Receita | null> {
    const list = await this.getReceitas();
    const idx = list.findIndex(r => r.id === id);
    if (idx === -1) return null;
    if (actor) {
      if (!can(actor, Permission.RETIFICAR_RECEITA)) {
        throw new Error('Acesso negado: perfil atual não possui permissão para atualizar receitas.');
      }
      if (!canAccessFilialData(actor, list[idx].filialId)) {
        throw new Error('Acesso negado: atualização restrita à própria congregação.');
      }
    }
    list[idx] = { ...list[idx], ...updates };
    setStored('st_receitas', list);
    return list[idx];
  },
  async retificarReceita(
    id: string,
    motivo: string,
    retificadoPor: string,
    substituicao?: Partial<Omit<Receita, 'id' | 'criadoEm'>>,
    actor?: User
  ): Promise<{ original: Receita; substituta?: Receita }> {
    if (actor && !can(actor, Permission.RETIFICAR_RECEITA)) {
      throw new Error('Acesso negado: perfil atual não possui permissão para retificar receitas.');
    }
    const motivoLimpo = (motivo || '').trim();
    if (!motivoLimpo) {
      throw new Error('Motivo da retificação/estorno é obrigatório para trilha de auditoria.');
    }

    const [list, closed, prestacoes] = await Promise.all([
      this.getReceitas(),
      this.getPeriodosEncerrados(),
      this.getPrestacoes()
    ]);
    const idx = list.findIndex(r => r.id === id);
    if (idx === -1) {
      throw new Error('Receita original não encontrada.');
    }
    const atual = list[idx];
    if (actor && !canAccessFilialData(actor, atual.filialId)) {
      throw new Error('Acesso negado: retificação restrita à própria congregação.');
    }
    if (atual.cancelado || atual.statusContabil === 'RETIFICADO') {
      throw new Error('Este lançamento de receita já foi estornado/retificado anteriormente.');
    }
    const mesOriginal = (atual.data || '').slice(0, 7);
    if (isCompetenciaFechada(mesOriginal, atual.filialId, closed, prestacoes)) {
      throw new Error(`Competência ${mesOriginal} já está encerrada/homologada pela Sede. Retificação bloqueada.`);
    }
    if (substituicao?.data) {
      const mesNovo = substituicao.data.slice(0, 7);
      if (isCompetenciaFechada(mesNovo, atual.filialId, closed, prestacoes)) {
        throw new Error(`Competência ${mesNovo} já está encerrada/homologada pela Sede. Retificadora bloqueada.`);
      }
    }

    const agora = new Date().toISOString();
    const original: Receita = {
      ...atual,
      cancelado: true,
      statusContabil: 'RETIFICADO',
      motivoRetificacao: motivoLimpo,
      retificadoEm: agora,
      retificadoPor
    };

    const nextList = [...list];
    nextList[idx] = original;

    let substituta: Receita | undefined;
    if (substituicao && typeof substituicao.valor === 'number' && substituicao.valor > 0) {
      const mergedCand = { ...atual, ...substituicao };
      const isIsentaRepasse = Boolean(mergedCand.isIsentaRepasse);
      let isencaoAutorizadaPor: string | undefined = undefined;
      let isencaoAutorizadaPorUid: string | undefined = undefined;
      let isencaoAutorizadaPorRole: UserRole | undefined = undefined;
      let motivoIsencao: string | undefined = undefined;
      let documentoRefIsencao: string | undefined = undefined;

      if (isIsentaRepasse) {
        const checkIsencao = validarAutorizacaoIsencaoRepasse(mergedCand, actor);
        if (!checkIsencao.autorizada || !actor) {
          const motivoRecusa =
            checkIsencao.motivoRecusa || 'Governança institucional de isenção não comprovada.';
          await this.addAuditoriaLog({
            usuario: actor?.name || retificadoPor || 'Sistema',
            role: actor?.role || 'UNKNOWN',
            data: agora.split('T')[0],
            hora: new Date().toLocaleTimeString('pt-BR'),
            ip: '127.0.0.1',
            filial_id: atual.filialId,
            acao: `[BLOQUEIO ISENÇÃO REPASSE] Tentativa não autorizada de isenção na retificação de ${atual.id} rejeitada (fail-closed): ${motivoRecusa}`
          });
          throw new Error(`Isenção de repasse rejeitada na retificação: ${motivoRecusa}`);
        }
        isencaoAutorizadaPor = actor.name;
        isencaoAutorizadaPorUid = actor.id;
        isencaoAutorizadaPorRole = actor.role;
        motivoIsencao = mergedCand.motivoIsencao?.trim();
        documentoRefIsencao = mergedCand.documentoRefIsencao?.trim();
      }

      const meioResolvido =
        substituicao.meioFinanceiro ||
        (substituicao.formaPagamento
          ? sugerirMeioFinanceiro(substituicao.formaPagamento)
          : atual.meioFinanceiro || sugerirMeioFinanceiro(atual.formaPagamento));

      substituta = {
        ...atual,
        ...substituicao,
        meioFinanceiro: meioResolvido,
        isIsentaRepasse,
        isencaoAutorizadaPor,
        isencaoAutorizadaPorUid,
        isencaoAutorizadaPorRole,
        motivoIsencao,
        documentoRefIsencao,
        id: `rec_ret_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        cancelado: false,
        statusContabil: 'RETIFICADORA',
        registroOriginalId: original.id,
        motivoRetificacao: motivoLimpo,
        criadoEm: agora,
        criadoPor: actor?.name || retificadoPor
      };
      nextList.unshift(substituta);
    }

    setStored('st_receitas', nextList);
    await this.addAuditoriaLog({
      usuario: retificadoPor,
      role: actor?.role || 'TESOUREIRO',
      data: agora.split('T')[0],
      hora: new Date().toLocaleTimeString('pt-BR'),
      ip: '127.0.0.1',
      filial_id: original.filialId,
      acao: `[RETIFICAÇÃO RECEITA] Original ${original.id} (R$ ${original.valor.toFixed(2)}) retificada. Motivo: ${motivoLimpo}${substituta ? ` -> Nova ${substituta.id} (R$ ${substituta.valor.toFixed(2)})` : ' (Estorno integral)'}`
    });

    return { original, substituta };
  },

  // DESPESAS
  async getDespesas(requester?: User): Promise<Despesa[]> {
    const all = getStored<Despesa[]>('st_despesas', initialDespesas, true);
    if (requester && requester.filialId !== 'SEDE') {
      return all.filter(d => d.filialId === requester.filialId);
    }
    return all;
  },
  async addDespesa(desp: Omit<Despesa, 'id' | 'criadoEm'>, actor?: User): Promise<Despesa> {
    if (actor) {
      if (!can(actor, Permission.LANCAR_DESPESA)) {
        throw new Error('Acesso negado: perfil atual não possui permissão para lançar despesas.');
      }
      if (!canAccessFilialData(actor, desp.filialId)) {
        throw new Error('Acesso negado: operação restrita à própria congregação.');
      }
    }
    const meioResolvido = desp.meioFinanceiro || sugerirMeioFinanceiro(desp.formaPagamento);
    if (meioResolvido !== 'CAIXA_FISICO' && meioResolvido !== 'CONTA_BANCARIA') {
      throw new Error(
        'Bloqueio de Custódia: Despesa sem origem financeira definida (CAIXA_FISICO ou CONTA_BANCARIA) é bloqueada até conciliação.'
      );
    }

    if (!desp.data || !/^\d{4}-\d{2}-\d{2}$/.test(desp.data)) {
      throw new Error('Data inválida: formato YYYY-MM-DD obrigatório.');
    }
    const compDesp = (desp as any).competenciaContabil;
    if (compDesp && compDesp !== desp.data.slice(0, 7)) {
      throw new Error(`Competência contábil (${compDesp}) diverge da data da despesa (${desp.data.slice(0, 7)}).`);
    }
    const mes = desp.data.slice(0, 7);
    const [list, aberturas, prestacoes, closed, receitas, transferencias] = await Promise.all([
      this.getDespesas(),
      this.getAberturas(),
      this.getPrestacoes(),
      this.getPeriodosEncerrados(desp.filialId),
      this.getReceitas(),
      this.getTransferenciasCustodia()
    ]);

    if (isCompetenciaFechada(mes, desp.filialId, closed, prestacoes)) {
      throw new Error(
        `Competência ${mes} já está encerrada/homologada pela Sede para ${desp.filialId}. Lançamento bloqueado.`
      );
    }

    const pos = calcularPosicaoFinanceiraSegregada({
      filialId: desp.filialId,
      mesReferencia: mes,
      receitas,
      despesas: list,
      aberturas,
      prestacoes,
      closedMonths: closed,
      transferenciasInternas: transferencias
    });
    if (pos.bloqueioAbertura) {
      throw new Error(
        `Bloqueio de Custódia (Fail-Closed): Competência ${mes} de ${desp.filialId} sem certificado de abertura válido (${pos.motivoBloqueio || 'CERTIFICADO_AUSENTE'}).`
      );
    }

    const created: Despesa = {
      ...desp,
      meioFinanceiro: meioResolvido,
      id: `des_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      criadoEm: new Date().toISOString()
    };
    setStored('st_despesas', [created, ...list]);
    return created;
  },
  async updateDespesa(id: string, updates: Partial<Despesa>, actor?: User): Promise<Despesa | null> {
    if (actor && !can(actor, Permission.HOMOLOGAR_PRESTACAO_SEDE)) {
      throw new Error('Acesso negado: apenas Tesouraria da Sede pode atualizar/homologar despesa.');
    }
    const list = await this.getDespesas();
    const idx = list.findIndex(d => d.id === id);
    if (idx === -1) return null;
    list[idx] = { ...list[idx], ...updates };
    setStored('st_despesas', list);
    return list[idx];
  },
  async retificarDespesa(
    id: string,
    motivo: string,
    retificadoPor: string,
    substituicao?: Partial<Omit<Despesa, 'id' | 'criadoEm'>>,
    actor?: User
  ): Promise<{ original: Despesa; estorno: Despesa; substituta?: Despesa }> {
    if (actor && !can(actor, Permission.RETIFICAR_DESPESA)) {
      throw new Error('Acesso negado: perfil atual não possui permissão para retificar despesas.');
    }
    const motivoLimpo = (motivo || '').trim();
    if (!motivoLimpo) {
      throw new Error('Motivo da retificação/estorno é obrigatório para trilha de auditoria.');
    }

    const [list, aberturas, prestacoes, closed, receitas, transferencias] = await Promise.all([
      this.getDespesas(),
      this.getAberturas(),
      this.getPrestacoes(),
      this.getPeriodosEncerrados(),
      this.getReceitas(),
      this.getTransferenciasCustodia()
    ]);
    const idx = list.findIndex(d => d.id === id);
    if (idx === -1) {
      throw new Error('Despesa original não encontrada.');
    }
    const atual = list[idx];
    if (actor && !canAccessFilialData(actor, atual.filialId)) {
      throw new Error('Acesso negado: retificação restrita à própria congregação.');
    }
    if (atual.cancelado || atual.statusContabil === 'RETIFICADO') {
      throw new Error('Este lançamento de despesa já foi estornado/retificado anteriormente.');
    }

    const mesOriginal = (atual.data || '').slice(0, 7);
    if (isCompetenciaFechada(mesOriginal, atual.filialId, closed, prestacoes)) {
      throw new Error(`Competência ${mesOriginal} já está encerrada/homologada pela Sede. Retificação bloqueada.`);
    }
    if (substituicao?.data) {
      const mesNovo = substituicao.data.slice(0, 7);
      if (isCompetenciaFechada(mesNovo, atual.filialId, closed, prestacoes)) {
        throw new Error(`Competência ${mesNovo} já está encerrada/homologada pela Sede. Retificadora bloqueada.`);
      }
    }

    const agora = new Date().toISOString();
    const original: Despesa = {
      ...atual,
      cancelado: true,
      statusContabil: 'RETIFICADO',
      motivoRetificacao: motivoLimpo,
      retificadoEm: agora,
      retificadoPor
    };

    const estorno: Despesa = {
      ...atual,
      id: `des_est_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      valor: -Math.abs(atual.valor),
      cancelado: true,
      status: 'Estornado',
      statusContabil: 'ESTORNO',
      registroOriginalId: original.id,
      motivoRetificacao: motivoLimpo,
      retificadoEm: agora,
      retificadoPor,
      criadoEm: agora,
      criadoPor: retificadoPor
    };

    const nextList = [...list];
    nextList[idx] = original;
    nextList.unshift(estorno);

    let substituta: Despesa | undefined;
    if (substituicao && typeof substituicao.valor === 'number' && substituicao.valor > 0) {
      const meioResolvido =
        substituicao.meioFinanceiro ||
        (substituicao.formaPagamento
          ? sugerirMeioFinanceiro(substituicao.formaPagamento)
          : atual.meioFinanceiro || sugerirMeioFinanceiro(atual.formaPagamento));
      if (meioResolvido !== 'CAIXA_FISICO' && meioResolvido !== 'CONTA_BANCARIA') {
        throw new Error(
          'Bloqueio de Custódia: Despesa retificadora sem origem financeira definida (CAIXA_FISICO ou CONTA_BANCARIA) é bloqueada.'
        );
      }
      const mesNovo = (substituicao.data || atual.data || '').slice(0, 7);
      const pos = calcularPosicaoFinanceiraSegregada({
        filialId: atual.filialId,
        mesReferencia: mesNovo,
        receitas,
        despesas: nextList,
        aberturas,
        prestacoes,
        closedMonths: closed,
        transferenciasInternas: transferencias
      });
      if (pos.bloqueioAbertura) {
        throw new Error(
          `Bloqueio de Custódia (Fail-Closed): Competência ${mesNovo} de ${atual.filialId} sem certificado de abertura válido (${pos.motivoBloqueio || 'CERTIFICADO_AUSENTE'}).`
        );
      }

      substituta = {
        ...atual,
        ...substituicao,
        meioFinanceiro: meioResolvido,
        id: `des_ret_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        cancelado: false,
        statusContabil: 'RETIFICADORA',
        registroOriginalId: original.id,
        motivoRetificacao: motivoLimpo,
        criadoEm: agora,
        criadoPor: retificadoPor
      };
      nextList.unshift(substituta);
    }

    setStored('st_despesas', nextList);
    await this.addAuditoriaLog({
      usuario: retificadoPor,
      role: actor?.role || 'TESOUREIRO',
      data: agora.split('T')[0],
      hora: new Date().toLocaleTimeString('pt-BR'),
      ip: '127.0.0.1',
      filial_id: original.filialId,
      acao: `[RETIFICAÇÃO DESPESA] Original ${original.id} (R$ ${original.valor.toFixed(2)}) retificada com estorno ${estorno.id} (R$ ${estorno.valor.toFixed(2)}). Motivo: ${motivoLimpo}${substituta ? ` -> Nova ${substituta.id} (R$ ${substituta.valor.toFixed(2)})` : ' (Estorno integral)'}`
    });

    return { original, estorno, substituta };
  },

  // TRANSFERÊNCIAS INTERNAS ENTRE CUSTÓDIAS (NEUTRAS)
  async getTransferenciasCustodia(): Promise<TransferenciaCustodia[]> {
    return getStored<TransferenciaCustodia[]>('st_transferencias_custodia', [], true);
  },
  async addTransferenciaCustodia(
    tr: Omit<TransferenciaCustodia, 'id' | 'criadoEm'>,
    actor?: User
  ): Promise<TransferenciaCustodia> {
    if (actor) {
      if (!can(actor, Permission.TRANSFERIR_CUSTODIA)) {
        throw new Error('Acesso negado: perfil atual não possui permissão para transferir entre custódias.');
      }
      if (!canAccessFilialData(actor, tr.filialId)) {
        throw new Error('Acesso negado: operação restrita à própria congregação.');
      }
    }
    if (tr.origem === tr.destino) {
      throw new Error('Origem e destino da transferência de custódia devem ser distintos.');
    }
    if (!Number.isFinite(tr.valor) || tr.valor <= 0) {
      throw new Error('Valor da transferência entre custódias deve ser maior que zero.');
    }

    const mes = (tr.data || '').slice(0, 7);
    const [list, aberturas, prestacoes, closed, receitas, despesas] = await Promise.all([
      this.getTransferenciasCustodia(),
      this.getAberturas(),
      this.getPrestacoes(),
      this.getPeriodosEncerrados(tr.filialId),
      this.getReceitas(),
      this.getDespesas()
    ]);

    if (isCompetenciaFechada(mes, tr.filialId, closed, prestacoes)) {
      throw new Error(
        `Competência ${mes} já está encerrada/homologada pela Sede para ${tr.filialId}. Transferência bloqueada.`
      );
    }

    const pos = calcularPosicaoFinanceiraSegregada({
      filialId: tr.filialId,
      mesReferencia: mes,
      receitas,
      despesas,
      aberturas,
      prestacoes,
      closedMonths: closed,
      transferenciasInternas: list
    });
    if (pos.bloqueioAbertura) {
      throw new Error(
        `Bloqueio de Custódia (Fail-Closed): Competência ${mes} de ${tr.filialId} sem certificado de abertura válido (${pos.motivoBloqueio || 'CERTIFICADO_AUSENTE'}).`
      );
    }

    const created: TransferenciaCustodia = {
      ...tr,
      id: `trc_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      criadoEm: new Date().toISOString()
    };
    setStored('st_transferencias_custodia', [created, ...list]);
    return created;
  },

  // SESSÕES DE APURAÇÃO / FECHAMENTO DE CULTO
  async getSessoesCulto(): Promise<SessaoApuracaoCulto[]> {
    return getStored<SessaoApuracaoCulto[]>('st_sessoes_culto', []);
  },
  async addSessaoCulto(
    sessao: Omit<SessaoApuracaoCulto, 'id' | 'criadoEm'>,
    actor?: User
  ): Promise<SessaoApuracaoCulto> {
    if (actor) {
      const reqPerm =
        sessao.proposito === 'GERAR'
          ? Permission.APURAR_CULTO_GERAR
          : Permission.APURAR_CULTO_CONFERIR;
      if (!can(actor, reqPerm)) {
        throw new Error('Acesso negado: perfil atual não possui permissão para esta modalidade de apuração de culto.');
      }
      if (!canAccessFilialData(actor, sessao.filialId)) {
        throw new Error('Acesso negado: operação restrita à própria congregação.');
      }
    }
    const list = await this.getSessoesCulto();
    if (
      sessao.proposito === 'GERAR' &&
      list.some(s => s.proposito === 'GERAR' && s.chaveUnica === sessao.chaveUnica)
    ) {
      throw new Error(
        `Duplicidade bloqueada: já existe sessão GERADA para ${sessao.culto} em ${sessao.data}. Utilize "Apenas Conferir Lançamentos" ou retifique o lançamento original.`
      );
    }
    const created: SessaoApuracaoCulto = {
      ...sessao,
      id: `ses_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      criadoEm: new Date().toISOString()
    };
    setStored('st_sessoes_culto', [created, ...list]);
    return created;
  },

  // CONTAS A PAGAR
  async getContasPagar(requester?: User): Promise<ContaPagar[]> {
    const all = getStored<ContaPagar[]>('st_contas_pagar', initialContasPagar);
    if (requester && requester.filialId !== 'SEDE') {
      return all.filter(c => c.filialId === requester.filialId);
    }
    return all;
  },
  async addContaPagar(c: Omit<ContaPagar, 'id' | 'criadoEm'>, actor?: User): Promise<ContaPagar> {
    if (actor) {
      if (!can(actor, Permission.GERIR_CONTAS_PAGAR)) {
        throw new Error('Acesso negado: perfil atual não possui permissão para agendar contas a pagar.');
      }
      if (!canAccessFilialData(actor, c.filialId)) {
        throw new Error('Acesso negado: operação restrita à própria congregação.');
      }
    }
    const list = await this.getContasPagar();
    const created: ContaPagar = {
      ...c,
      id: `cp_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`,
      criadoEm: new Date().toISOString().split('T')[0]
    };
    setStored('st_contas_pagar', [created, ...list]);
    return created;
  },
  async updateContaPagar(id: string, updates: Partial<ContaPagar>, actor?: User): Promise<void> {
    const list = await this.getContasPagar();
    const idx = list.findIndex(c => c.id === id);
    if (idx !== -1) {
      if (actor) {
        if (!can(actor, Permission.GERIR_CONTAS_PAGAR)) {
          throw new Error('Acesso negado: perfil atual não possui permissão para baixar contas a pagar.');
        }
        if (!canAccessFilialData(actor, list[idx].filialId)) {
          throw new Error('Acesso negado: operação restrita à própria congregação.');
        }
      }
      list[idx] = { ...list[idx], ...updates };
      setStored('st_contas_pagar', list);
    }
  },

  // DIZIMISTAS
  async getDizimistas(): Promise<Dizimista[]> {
    return getStored<Dizimista[]>('st_dizimistas', initialDizimistas);
  },
  async addDizimista(diz: Omit<Dizimista, 'id' | 'criadoEm'>): Promise<Dizimista> {
    const list = await this.getDizimistas();
    const created: Dizimista = {
      ...diz,
      id: `diz_${Date.now()}`,
      criadoEm: new Date().toISOString()
    };
    setStored('st_dizimistas', [created, ...list]);
    return created;
  },

  // PRESTAÇÕES DE CONTAS E HOMOLOGAÇÃO (LOTE 2)
  async getPrestacoes(requester?: User): Promise<PrestacaoContas[]> {
    const all = getStored<PrestacaoContas[]>('st_prestacoes', initialPrestacoes, true);
    if (requester && requester.filialId !== 'SEDE') {
      return all.filter(p => p.filialId === requester.filialId);
    }
    return all;
  },
  async addPrestacao(p: Omit<PrestacaoContas, 'id'>): Promise<PrestacaoContas> {
    const list = await this.getPrestacoes();
    const created: PrestacaoContas = {
      ...p,
      id: `pr_${Date.now()}`
    };
    setStored('st_prestacoes', [created, ...list]);
    return created;
  },
  async updatePrestacao(id: string, updates: Partial<PrestacaoContas>): Promise<void> {
    const list = await this.getPrestacoes();
    const idx = list.findIndex(p => p.id === id);
    if (idx !== -1) {
      list[idx] = { ...list[idx], ...updates };
      setStored('st_prestacoes', list);
    }
  },
  async submeterPrestacaoComFechamento(params: {
    filialId: string;
    mesReferencia: string;
    enviadoPor: string;
    enviadoPorUid?: string;
    submitterUser?: User;
    observacoes?: string;
  }) {
    if (params.submitterUser) {
      const checkSub = canSubmeterPrestacao(params.submitterUser, params.filialId);
      if (!checkSub.allowed) {
        throw new Error(checkSub.reason || 'Usuário sem permissão para submeter prestação.');
      }
    }

    const [list, receitas, despesas, aberturas, transferencias, closed] = await Promise.all([
      this.getPrestacoes(),
      this.getReceitas(),
      this.getDespesas(),
      this.getAberturas(),
      this.getTransferenciasCustodia(),
      this.getPeriodosEncerrados(params.filialId)
    ]);

    const existente = list.find(
      p => p.filialId === params.filialId && p.mesReferencia === params.mesReferencia
    );

    if (
      existente &&
      (existente.status === 'Aprovado' ||
        existente.status === 'Homologada' ||
        isCompetenciaFechada(params.mesReferencia, params.filialId, closed, list))
    ) {
      throw new Error(
        `Competência ${params.mesReferencia} já está homologada e encerrada para esta unidade. Submissão duplicada bloqueada.`
      );
    }

    const versao = (existente?.versao || 0) + 1;

    const posicaoSnapshot = calcularPosicaoFinanceiraSegregada({
      filialId: params.filialId,
      mesReferencia: params.mesReferencia,
      receitas,
      despesas,
      aberturas,
      prestacoes: list,
      closedMonths: closed,
      transferenciasInternas: transferencias
    });

    if (posicaoSnapshot.bloqueioAbertura) {
      throw new Error(
        `Submissão bloqueada: Competência ${params.mesReferencia} não possui abertura financeira ou certificado de saldo inicial homologado (${posicaoSnapshot.motivoBloqueio || 'CERTIFICADO_AUSENTE'}). O regulamento institucional veda prestação de contas com abertura pendente.`
      );
    }

    const hashIntegridade = gerarHashSnapshotDeterministico({
      filialId: params.filialId,
      mesReferencia: params.mesReferencia,
      versao,
      posicaoSnapshot
    });

    const prestacao: PrestacaoContas = {
      id: existente?.id || `pr-${params.filialId}-${params.mesReferencia}`,
      filialId: params.filialId,
      mesReferencia: params.mesReferencia,
      status: 'Em análise',
      situacao:
        existente?.vistoDirigenteLocal && existente.status !== 'Rejeitado'
          ? 'Aguardando Homologação da Sede'
          : 'Aguardando Ciência do Dirigente',
      versao,
      vistoDirigenteLocal:
        existente?.status === 'Rejeitado' ? false : (existente?.vistoDirigenteLocal ?? false),
      vistoPorUid:
        existente?.status === 'Rejeitado' ? undefined : existente?.vistoPorUid,
      dataVistoDirigente:
        existente?.status === 'Rejeitado' ? undefined : existente?.dataVistoDirigente,
      governancaDirigente:
        existente?.status === 'Rejeitado' ? undefined : existente?.governancaDirigente,
      enviadoPor: params.submitterUser?.name || params.enviadoPor,
      enviadoPorUid: params.submitterUser?.id || params.enviadoPorUid,
      enviadoEm: new Date().toISOString().split('T')[0],
      observacoes: params.observacoes || 'Submissão formal mensal',
      hashIntegridade,
      snapshotFinanceiro: posicaoSnapshot
    };

    const fechamento = {
      versao,
      hashIntegridade,
      posicaoSnapshot
    };

    const filtered = list.filter(
      p => !(p.filialId === params.filialId && p.mesReferencia === params.mesReferencia)
    );
    setStored('st_prestacoes', [prestacao, ...filtered]);

    await this.addAuditoriaLog({
      usuario: prestacao.enviadoPor || params.enviadoPor,
      role: params.submitterUser?.role || 'TESOUREIRO',
      data: new Date().toISOString().split('T')[0],
      hora: new Date().toLocaleTimeString('pt-BR'),
      ip: '127.0.0.1',
      filial_id: params.filialId,
      acao: `[SUBMISSÃO PRESTAÇÃO] ${params.filialId}/${params.mesReferencia} v${versao} submetida. Hash: ${hashIntegridade} | Físico R$ ${posicaoSnapshot.saldoAtualFisico.toFixed(2)} | Banco R$ ${posicaoSnapshot.saldoAtualBanco.toFixed(2)}.`
    });

    return { prestacao, fechamento };
  },
  async darCienciaDirigente(
    id: string,
    dirigente: User,
    observacoes?: string
  ): Promise<PrestacaoContas> {
    const list = await this.getPrestacoes();
    const idx = list.findIndex(p => p.id === id);
    if (idx === -1) {
      throw new Error('Prestação de contas não localizada para concessão de ciência.');
    }

    const alvo = list[idx];
    const check = canDarCienciaDirigente(dirigente, alvo);
    if (!check.allowed) {
      throw new Error(check.reason || 'Não autorizado a conceder ciência do Dirigente Local.');
    }

    const agoraIso = new Date().toISOString();
    const updated: PrestacaoContas = {
      ...alvo,
      vistoDirigenteLocal: true,
      vistoPorUid: dirigente.id,
      dataVistoDirigente: agoraIso,
      situacao: 'Aguardando Homologação da Sede',
      governancaDirigente: {
        cienciaStatus: 'Ciência Concedida',
        dirigenteNome: dirigente.name,
        dirigenteUid: dirigente.id,
        dataCiencia: new Date().toLocaleDateString('pt-BR')
      },
      observacoes: observacoes ? `${alvo.observacoes || ''} | Ciência Dirigente: ${observacoes}`.trim() : alvo.observacoes
    };

    const nextList = [...list];
    nextList[idx] = updated;
    setStored('st_prestacoes', nextList);

    await this.addAuditoriaLog({
      usuario: dirigente.name,
      role: dirigente.role,
      data: agoraIso.split('T')[0],
      hora: new Date().toLocaleTimeString('pt-BR'),
      ip: '127.0.0.1',
      filial_id: alvo.filialId,
      acao: `[CIÊNCIA DIRIGENTE] Prestação ${alvo.filialId}/${alvo.mesReferencia} recebeu ciência obrigatória do Dirigente Local (${dirigente.name}).`
    });

    return updated;
  },
  async homologarPrestacaoSede(
    id: string,
    homologador: User | string,
    observacoes?: string
  ): Promise<PrestacaoContas | null> {
    const list = await this.getPrestacoes();
    const idx = list.findIndex(p => p.id === id);
    if (idx === -1) return null;

    const alvo = list[idx];

    if (alvo.status === 'Aprovado' || alvo.status === 'Homologada') {
      throw new Error(
        `Duplicidade bloqueada: a prestação ${alvo.filialId}/${alvo.mesReferencia} já foi homologada anteriormente.`
      );
    }

    const temCienciaDirigente = Boolean(
      alvo.vistoDirigenteLocal || alvo.governancaDirigente?.cienciaStatus === 'Ciência Concedida'
    );
    if (!temCienciaDirigente) {
      throw new Error(
        'Homologação bloqueada: é obrigatória a ciência prévia do Dirigente Local antes da homologação pela Tesouraria da Sede.'
      );
    }

    let homologadoPor: string;
    let homologadoUid: string | undefined;
    let homologadoRole: string = 'TESOUREIRO';

    if (typeof homologador === 'string') {
      homologadoPor = homologador;
      if (alvo.enviadoPor && alvo.enviadoPor === homologadoPor) {
        throw new Error(
          'Segregação de funções: quem submeteu a prestação não pode homologar a mesma prestação.'
        );
      }
    } else {
      const check = canHomologarPrestacao(homologador, alvo);
      if (!check.allowed) {
        throw new Error(check.reason || 'Usuário não autorizado a homologar esta prestação.');
      }
      homologadoPor = homologador.name;
      homologadoUid = homologador.id;
      homologadoRole = homologador.role;
    }

    const dataHomologacao = new Date().toISOString().split('T')[0];

    const [receitas, despesas, aberturas, transferencias, closed] = await Promise.all([
      this.getReceitas(),
      this.getDespesas(),
      this.getAberturas(),
      this.getTransferenciasCustodia(),
      this.getPeriodosEncerrados(alvo.filialId)
    ]);

    const posicaoFinal = calcularPosicaoFinanceiraSegregada({
      filialId: alvo.filialId,
      mesReferencia: alvo.mesReferencia,
      receitas,
      despesas,
      aberturas,
      prestacoes: list,
      closedMonths: closed,
      transferenciasInternas: transferencias
    });

    if (posicaoFinal.bloqueioAbertura) {
      throw new Error(
        `Homologação bloqueada: Competência ${alvo.mesReferencia} não possui abertura financeira ou certificado de saldo inicial homologado (${posicaoFinal.motivoBloqueio || 'CERTIFICADO_AUSENTE'}). O regulamento institucional veda homologação com abertura pendente.`
      );
    }

    const versaoAtual = alvo.versao || 1;
    const hashFinal = gerarHashSnapshotDeterministico({
      filialId: alvo.filialId,
      mesReferencia: alvo.mesReferencia,
      versao: versaoAtual,
      posicaoSnapshot: posicaoFinal
    });

    const updatedPrestacao: PrestacaoContas = {
      ...alvo,
      status: 'Aprovado',
      situacao: 'Homologada pela Sede',
      analisadoPor: homologadoPor,
      analisadoPorUid: homologadoUid,
      analisadoEm: dataHomologacao,
      observacoes: observacoes || alvo.observacoes,
      snapshotFinanceiro: posicaoFinal,
      hashIntegridade: hashFinal,
      fechadoEm: new Date().toISOString()
    };

    const nextList = [...list];
    nextList[idx] = updatedPrestacao;
    setStored('st_prestacoes', nextList);

    // Fechar competência homologada para a filial
    await this.savePeriodoEncerramento(alvo.filialId, alvo.mesReferencia, homologadoPor);

    // Gerar transporte certificado M -> M+1 vinculado ao hash
    const transporte = gerarAberturaTransporteMensal(posicaoFinal, homologadoPor, {
      uid: homologadoUid,
      role: (homologadoRole as UserRole) || 'TESOUREIRO',
      hashIntegridade: hashFinal
    });
    if (transporte) {
      await this.saveAbertura(
        {
          ...transporte,
          documentoRef: `${transporte.documentoRef} (${hashFinal})`
        },
        typeof homologador === 'string' ? undefined : homologador
      );
    }

    await this.addAuditoriaLog({
      usuario: homologadoPor,
      role: homologadoRole,
      data: dataHomologacao,
      hora: new Date().toLocaleTimeString('pt-BR'),
      ip: '127.0.0.1',
      filial_id: alvo.filialId,
      acao: `[HOMOLOGAÇÃO SEDE] Prestação ${alvo.filialId}/${alvo.mesReferencia} homologada (${homologadoRole}). Hash: ${hashFinal} | Saldo transportado: Físico R$ ${posicaoFinal.saldoAtualFisico.toFixed(2)} | Banco R$ ${posicaoFinal.saldoAtualBanco.toFixed(2)}.`
    });

    return updatedPrestacao;
  },
  async devolverPrestacaoSede(
    id: string,
    analista: User | string,
    motivo: string
  ): Promise<PrestacaoContas> {
    const motivoLimpo = (motivo || '').trim();
    if (!motivoLimpo) {
      throw new Error('Motivo da devolução/rejeição é obrigatório para rastreabilidade.');
    }

    const list = await this.getPrestacoes();
    const idx = list.findIndex(p => p.id === id);
    if (idx === -1) {
      throw new Error('Prestação de contas não encontrada.');
    }
    const alvo = list[idx];
    if (alvo.status === 'Aprovado' || alvo.status === 'Homologada') {
      throw new Error('Não é possível devolver uma prestação já homologada pela Sede.');
    }

    let analisadoPor: string;
    let analisadoUid: string | undefined;
    let analistaRole = 'TESOUREIRO';

    if (typeof analista === 'string') {
      analisadoPor = analista;
    } else {
      const checkDevolver = canDevolverPrestacao(analista, alvo);
      if (!checkDevolver.allowed) {
        throw new Error(
          checkDevolver.reason ||
            'Apenas a Tesouraria da Sede ou o Dirigente Local da congregação pode devolver prestações.'
        );
      }
      analisadoPor = analista.name;
      analisadoUid = analista.id;
      analistaRole = analista.role;
    }

    const dataAnalise = new Date().toISOString().split('T')[0];
    const updated: PrestacaoContas = {
      ...alvo,
      status: 'Rejeitado',
      situacao: 'Rejeitada / Devolvida',
      motivoRejeicao: motivoLimpo,
      observacoes: motivoLimpo,
      analisadoPor,
      analisadoPorUid: analisadoUid,
      analisadoEm: dataAnalise
    };

    const nextList = [...list];
    nextList[idx] = updated;
    setStored('st_prestacoes', nextList);

    await this.addAuditoriaLog({
      usuario: analisadoPor,
      role: analistaRole,
      data: dataAnalise,
      hora: new Date().toLocaleTimeString('pt-BR'),
      ip: '127.0.0.1',
      filial_id: alvo.filialId,
      acao: `[DEVOLUÇÃO PRESTAÇÃO] ${alvo.filialId}/${alvo.mesReferencia} devolvida para ajustes. Motivo: ${motivoLimpo}`
    });

    return updated;
  },

  // AUDITORIA LOGS
  async getAuditoriaLogs(): Promise<AuditoriaLog[]> {
    return getStored<AuditoriaLog[]>('st_auditoria_logs', initialAuditoriaLogs);
  },
  async addAuditoriaLog(log: Omit<AuditoriaLog, 'id'>): Promise<void> {
    const list = await this.getAuditoriaLogs();
    const created: AuditoriaLog = {
      ...log,
      id: `log_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`
    };
    setStored('st_auditoria_logs', [created, ...list.slice(0, 199)]);
  },

  // ORÇAMENTO
  async getOrcamentos(): Promise<OrcamentoAnual[]> {
    return getStored<OrcamentoAnual[]>('st_orcamentos_anual', initialOrcamentos);
  },
  async saveOrcamento(item: OrcamentoAnual): Promise<void> {
    const list = await this.getOrcamentos();
    const filtered = list.filter(o => o.filialId !== item.filialId || o.ano !== item.ano);
    setStored('st_orcamentos_anual', [item, ...filtered]);
  },

  // TRANSAÇÕES BANCÁRIAS
  async getTransacoesBancarias(): Promise<TransacaoBancaria[]> {
    return getStored<TransacaoBancaria[]>('st_transacoes_bancarias', initialTransacoesBancarias, true);
  },
  async updateTransacaoBancaria(
    id: string,
    updates: Partial<TransacaoBancaria>,
    _filialId?: string
  ): Promise<void> {
    const list = await this.getTransacoesBancarias();
    const idx = list.findIndex(t => t.id === id);
    if (idx !== -1) {
      list[idx] = { ...list[idx], ...updates };
      setStored('st_transacoes_bancarias', list);
    }
  },
  async saveTransacoesBancarias(items: TransacaoBancaria[], _filialId?: string): Promise<void> {
    setStored('st_transacoes_bancarias', items);
  },

  // PATRIMÔNIO
  async getPatrimonios(requester?: User): Promise<Patrimonio[]> {
    const all = getStored<Patrimonio[]>('st_patrimonios', initialPatrimonios);
    if (requester && requester.filialId !== 'SEDE') {
      return all.filter(p => p.filialId === requester.filialId);
    }
    return all;
  },
  async addPatrimonio(
    item: Omit<Patrimonio, 'id' | 'codigoPatrimonial' | 'criadoEm'>,
    _fotoFile?: File,
    actor?: User
  ): Promise<Patrimonio> {
    if (actor) {
      if (!can(actor, Permission.GERIR_PATRIMONIO)) {
        throw new Error('Acesso negado: perfil atual não possui permissão para gestão patrimonial.');
      }
      if (!canAccessFilialData(actor, item.filialId)) {
        throw new Error('Acesso negado: gestão patrimonial restrita à própria congregação.');
      }
    }
    const list = await this.getPatrimonios();
    const created: Patrimonio = {
      ...item,
      id: `pat_${Date.now()}`,
      codigoPatrimonial: `PAT-${item.filialId}-${Math.floor(100 + Math.random() * 900)}`,
      criadoEm: new Date().toISOString()
    };
    setStored('st_patrimonios', [created, ...list]);
    return created;
  },
  async updatePatrimonio(id: string, updates: Partial<Patrimonio>, actor?: User): Promise<Patrimonio | null> {
    const list = await this.getPatrimonios();
    const idx = list.findIndex(p => p.id === id);
    if (idx === -1) return null;
    if (actor) {
      if (!can(actor, Permission.GERIR_PATRIMONIO)) {
        throw new Error('Acesso negado: perfil atual não possui permissão para alterar patrimônio.');
      }
      if (!canAccessFilialData(actor, list[idx].filialId)) {
        throw new Error('Acesso negado: gestão patrimonial restrita à própria congregação.');
      }
    }
    list[idx] = { ...list[idx], ...updates };
    setStored('st_patrimonios', list);
    return list[idx];
  },
  async deletePatrimonio(id: string, actor?: User): Promise<void> {
    const list = await this.getPatrimonios();
    const alvo = list.find(p => p.id === id);
    if (actor) {
      if (!can(actor, Permission.GERIR_PATRIMONIO)) {
        throw new Error('Acesso negado: perfil atual não possui permissão para baixar patrimônio.');
      }
      if (alvo && !canAccessFilialData(actor, alvo.filialId)) {
        throw new Error('Acesso negado: baixa patrimonial restrita à própria congregação.');
      }
    }
    setStored('st_patrimonios', list.filter(p => p.id !== id));
  },

  // TRANSFERÊNCIAS EMERGENCIAIS
  async getTransferenciasEmergenciais(): Promise<any[]> {
    return getStored<any[]>('st_transferencias_emergenciais', []);
  },

  // ABERTURAS
  async getAberturas(): Promise<AberturaFinanceiraUnidade[]> {
    return getStored<AberturaFinanceiraUnidade[]>('st_aberturas_unidade', initialAberturas, true);
  },
  async saveAbertura(ab: AberturaFinanceiraUnidade, actor?: User): Promise<void> {
    let toPersist: AberturaFinanceiraUnidade = { ...ab };
    if (actor) {
      if (!isSedeTreasuryUser(actor)) {
        throw new Error(
          'Acesso negado: apenas a Tesouraria da Sede pode registrar ou homologar certificado de abertura.'
        );
      }
      toPersist = {
        ...ab,
        certificador: actor.name,
        certificadorUid: actor.id,
        certificadorRole: actor.role,
        origemFonte: ab.origemFonte || 'SSOT_OFICIAL',
        homologadoEm: ab.homologadoEm || new Date().toISOString(),
        hashCertificado:
          ab.hashCertificado ||
          gerarHashSnapshotDeterministico({
            filialId: ab.filialId,
            competencia: ab.competencia,
            saldoInicialFisico: ab.saldoInicialFisico,
            saldoInicialBanco: ab.saldoInicialBanco,
            documentoRef: ab.documentoRef,
            certificadorUid: actor.id
          })
      };
      const check = validarCertificadoAbertura(toPersist, {
        expectedFilialId: toPersist.filialId,
        expectedCompetencia: toPersist.competencia,
        requireCertificadorAutorizado: true
      });
      if (!check.valido) {
        throw new Error(
          `Certificado de abertura inválido (${check.motivoBloqueio || 'CERTIFICADO_INVALIDO'}).`
        );
      }
    }

    const list = await this.getAberturas();
    const filtered = list.filter(
      a =>
        !(
          a.filialId === toPersist.filialId &&
          ((toPersist.competencia && a.competencia === toPersist.competencia) ||
            (!toPersist.competencia && !a.competencia && a.anoExercicio === toPersist.anoExercicio))
        )
    );
    setStored('st_aberturas_unidade', [toPersist, ...filtered]);

    if (actor) {
      await this.addAuditoriaLog({
        usuario: actor.name,
        role: actor.role,
        data: new Date().toISOString().split('T')[0],
        hora: new Date().toLocaleTimeString('pt-BR'),
        ip: '127.0.0.1',
        filial_id: toPersist.filialId,
        acao: `[CERTIFICADO ABERTURA REGISTRADO] ${toPersist.filialId}/${toPersist.competencia || toPersist.anoExercicio} (${toPersist.id}) certificado por ${actor.name} (${actor.id}). Hash: ${toPersist.hashCertificado} | Físico R$ ${Number(toPersist.saldoInicialFisico || 0).toFixed(2)} | Banco R$ ${Number(toPersist.saldoInicialBanco || 0).toFixed(2)}.`
      });
    }
  },

  async verificarCertificadoOficialSSOT(
    filialId: string,
    competencia: string,
    authToken?: string
  ): Promise<AberturaFinanceiraUnidade> {
    if (!filialId || !competencia) {
      throw new Error('[CERTIFICADO_SSOT_PARAM_INVALIDO] Filial e competência são obrigatórias.');
    }
    if (!authToken || !authToken.trim()) {
      throw new Error(
        '[CERTIFICADO_SSOT_NAO_AUTENTICADO] Token de sessão obrigatório para validar certificado oficial no SSOT.'
      );
    }
    if (typeof fetch !== 'function') {
      throw new Error(
        '[CERTIFICADO_SSOT_INDISPONIVEL] Cliente HTTP indisponível para consultar certificado no SSOT. Cache local não substitui a fonte oficial.'
      );
    }

    let res: Response;
    try {
      const qs = new URLSearchParams({ filialId, competencia }).toString();
      res = await fetch(`/api/certificados/abertura?${qs}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${authToken}`
        }
      });
    } catch (err: any) {
      throw new Error(
        `[CERTIFICADO_SSOT_INDISPONIVEL] Falha de comunicação com SSOT (${err?.message || 'network error'}). Operação bloqueada (fail-closed) sem fallback local.`
      );
    }

    let data: any = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }

    if (!res.ok || !data?.ssotVerified || !data?.certificado) {
      throw new Error(
        `[CERTIFICADO_SSOT_BLOQUEADO] ${data?.error || `Falha HTTP ${res.status} ao validar certificado oficial no SSOT.`}`
      );
    }

    const check = validarCertificadoAbertura(data.certificado, {
      expectedFilialId: filialId,
      expectedCompetencia: competencia,
      requireOfficialOrigin: true
    });
    if (!check.valido) {
      throw new Error(
        `[CERTIFICADO_SSOT_INVALIDO] Certificado retornado pelo SSOT reprovado na auditoria (${check.motivoBloqueio}).`
      );
    }

    return data.certificado as AberturaFinanceiraUnidade;
  },

  // PERÍODOS ENCERRADOS
  async getPeriodosEncerrados(_filialId?: string): Promise<string[]> {
    return getStored<string[]>('st_closed_months', [], true);
  },
  async savePeriodoEncerramento(
    filialId: string,
    periodo: string,
    _fechadoPor?: string
  ): Promise<string[]> {
    const chave = periodo.includes(':') ? periodo : `${filialId}:${periodo}`;
    const list = await this.getPeriodosEncerrados(filialId);
    if (!list.includes(chave)) {
      const updated = [...list, chave];
      setStored('st_closed_months', updated);
      return updated;
    }
    return list;
  },

  // IGREJAS
  async getIgrejas(): Promise<Filial[]> {
    return getStored<Filial[]>('st_filiais', listFiliais);
  },

  // SALDOS INICIAIS CERTIFICADOS
  async getSaldosIniciaisCertificados(): Promise<SaldoInicialCertificado[]> {
    const aberturas = await this.getAberturas();
    return aberturas
      .map(ab => ({ ab, cert: validarCertificadoAbertura(ab) }))
      .filter(({ cert }) => cert.valido)
      .map(({ ab, cert }) => ({
        id: ab.id,
        filialId: ab.filialId,
        competencia: ab.competencia || `${ab.anoExercicio || 2026}-01`,
        saldoFisico: cert.saldoFisico,
        saldoBanco: cert.saldoBanco,
        certificador: (ab.certificador || '').trim(),
        certificadorUid: ab.certificadorUid,
        certificadorRole: ab.certificadorRole,
        origemFonte: ab.origemFonte,
        hashCertificado: ab.hashCertificado,
        dataCertificacao: ab.dataAbertura || `${ab.competencia || '2026-11'}-01`,
        documentoRef: cert.origemSaldoInicial,
        observacoes: ab.observacoes
      }));
  },

  // USUÁRIOS, CONVITES E AUTENTICAÇÃO (LOTE 3 — PERSISTÊNCIA & FAIL-CLOSED)
  async getUsers(requester?: User): Promise<User[]> {
    const scopeResult = (list: User[]): User[] => {
      if (requester && requester.filialId !== 'SEDE') {
        return list.filter(u => u.filialId === requester.filialId);
      }
      return list;
    };
    const stored = getStored<User[] | null>('st_users_directory', null);
    if (Array.isArray(stored) && stored.length > 0) {
      // Garantir que novos perfis canônicos do seed (ex: SEGUNDO_TESOUREIRO) existam na lista se ainda não cadastrados
      const emails = new Set(stored.map(u => u.email.toLowerCase()));
      const missing = listUsers.filter(lu => !emails.has(lu.email.toLowerCase()));
      if (missing.length > 0) {
        const merged = [...stored, ...missing].map(sanitizeUserPublic);
        setStored('st_users_directory', merged);
        return scopeResult(merged);
      }
      return scopeResult(stored.map(sanitizeUserPublic));
    }
    const seeded = listUsers.map(sanitizeUserPublic);
    setStored('st_users_directory', seeded);
    return scopeResult(seeded);
  },

  async toggleUserActive(userId: string, ativo: boolean, requester: User): Promise<User> {
    if (!can(requester, Permission.SETTINGS_USERS)) {
      throw new Error('Não autorizado: apenas ADMIN ou PASTOR podem ativar/desativar usuários.');
    }
    if (userId === requester.id && !ativo) {
      throw new Error('Você não pode desativar a própria conta ativa.');
    }
    const users = await this.getUsers();
    const idx = users.findIndex(u => u.id === userId);
    if (idx === -1) {
      throw new Error('Usuário não localizado no diretório.');
    }
    const target = users[idx];
    if (requester.role === 'PASTOR') {
      if (target.role === 'ADMIN') {
        throw new Error('Pastores não possuem alçada para alterar contas ADMIN (TI).');
      }
      if (requester.filialId !== 'SEDE' && target.filialId !== requester.filialId) {
        throw new Error('Pastor local só pode gerenciar usuários da própria congregação.');
      }
    }

    const updatedUser = { ...target, ativo };
    const nextUsers = [...users];
    nextUsers[idx] = updatedUser;
    setStored('st_users_directory', nextUsers);

    await this.addAuditoriaLog({
      usuario: requester.name,
      role: requester.role,
      data: new Date().toISOString().split('T')[0],
      hora: new Date().toLocaleTimeString('pt-BR'),
      ip: '127.0.0.1',
      filial_id: target.filialId,
      acao: `[USUÁRIOS] Conta ${target.email} alterada para ${ativo ? 'ATIVA' : 'INATIVA'} por ${requester.name}.`
    });

    return updatedUser;
  },

  async getInvitations(): Promise<ConviteInstitucional[]> {
    return getStored<ConviteInstitucional[]>('st_invitations', []);
  },

  async createInvitation(params: {
    inviteeEmail: string;
    role: UserRole;
    filialId: string;
    requester: User;
  }): Promise<ConviteInstitucional> {
    const { requester, role, filialId } = params;
    const cleanEmail = params.inviteeEmail.trim().toLowerCase();

    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Informe um e-mail válido para emissão de convite.');
    }
    if (!can(requester, Permission.SETTINGS_USERS)) {
      throw new Error('Apenas administradores ou pastores autorizados podem emitir convites.');
    }
    if (role === 'ADMIN' && requester.role !== 'ADMIN') {
      throw new Error('Acesso não autorizado: apenas administradores de TI podem emitir convites ADMIN.');
    }
    if (requester.role === 'PASTOR' && filialId !== requester.filialId) {
      throw new Error('Fora da alçada institucional: pastores só podem convidar para sua própria congregação.');
    }
    if ((filialId === 'SEDE' || role === 'ADMIN') && requester.filialId !== 'SEDE') {
      throw new Error('Acesso não autorizado: convites para a Sede exigem vínculo com a Sede.');
    }

    const existingUsers = await this.getUsers();
    if (existingUsers.some(u => u.email.toLowerCase() === cleanEmail)) {
      throw new Error('Já existe uma conta cadastrada com este e-mail.');
    }

    const token = `ADBRAS-${Math.random().toString(36).substring(2, 6).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    const now = new Date();
    const expires = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    const invite: ConviteInstitucional = {
      id: `conv_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`,
      email: cleanEmail,
      role,
      filialId,
      token,
      status: 'Pendente',
      criadoPor: requester.name,
      criadoEm: now.toISOString(),
      expiresAt: expires.toISOString()
    };

    const list = await this.getInvitations();
    setStored('st_invitations', [invite, ...list]);

    await this.addAuditoriaLog({
      usuario: requester.name,
      role: requester.role,
      data: now.toISOString().split('T')[0],
      hora: now.toLocaleTimeString('pt-BR'),
      ip: '127.0.0.1',
      filial_id: filialId,
      acao: `[CONVITE EMITIDO] Convite ${invite.id} para ${cleanEmail} (${role} • ${filialId}).`
    });

    return invite;
  },

  async verifyInvitation(token: string, email?: string): Promise<ConviteInstitucional> {
    const cleanToken = (token || '').trim().toUpperCase();
    if (!cleanToken) {
      throw new Error('Informe o código de convite institucional.');
    }
    const list = await this.getInvitations();
    const found = list.find(c => c.token.toUpperCase() === cleanToken);
    if (!found) {
      throw new Error('Código de convite não localizado ou inválido.');
    }
    if (found.status !== 'Pendente') {
      throw new Error(`Este convite não está mais pendente (status atual: ${found.status}).`);
    }
    if (new Date(found.expiresAt).getTime() < Date.now()) {
      throw new Error('Este convite institucional expirou.');
    }
    if (email && found.email.toLowerCase() !== email.trim().toLowerCase()) {
      throw new Error('Este convite foi emitido exclusivamente para outro endereço de e-mail.');
    }
    return found;
  },

  async acceptInvitation(params: {
    token: string;
    email: string;
    name: string;
    password: string;
  }): Promise<User> {
    const cleanEmail = params.email.trim().toLowerCase();
    const cleanName = params.name.trim();
    if (!cleanName || cleanName.length < 3) {
      throw new Error('Informe seu nome completo para concluir o cadastro.');
    }
    if (
      !params.password ||
      params.password.length < 8 ||
      !/[A-Z]/.test(params.password) ||
      !/[0-9]/.test(params.password)
    ) {
      throw new Error(
        'Senha fraca: informe no mínimo 8 caracteres, com pelo menos uma letra maiúscula e um número.'
      );
    }

    const invite = await this.verifyInvitation(params.token, cleanEmail);
    const invites = await this.getInvitations();
    const updatedInvites = invites.map(c =>
      c.id === invite.id ? { ...c, status: 'Aceito' as const } : c
    );
    setStored('st_invitations', updatedInvites);

    const newUser: User = {
      id: `u_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      name: cleanName,
      email: cleanEmail,
      role: invite.role,
      filialId: invite.filialId,
      ativo: false // Aguardando homologação administrativa da Sede
    };

    const users = await this.getUsers();
    setStored('st_users_directory', [...users, newUser]);

    const credMap = getCredentialsMap();
    credMap[cleanEmail] = hashCredential(params.password, cleanEmail);
    setStored('st_user_credentials', credMap);

    await this.addAuditoriaLog({
      usuario: cleanEmail,
      role: invite.role,
      data: new Date().toISOString().split('T')[0],
      hora: new Date().toLocaleTimeString('pt-BR'),
      ip: '127.0.0.1',
      filial_id: invite.filialId,
      acao: `[CONVITE ACEITO] Cadastro concluído por ${cleanEmail} (${invite.role} • ${invite.filialId}). Conta criada como PENDENTE aguardando homologação.`
    });

    return sanitizeUserPublic(newUser);
  },

  async authenticateLocalUser(email: string, password: string): Promise<User> {
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail || !password) {
      throw new Error('E-mail e senha são obrigatórios.');
    }

    const users = await this.getUsers();
    const matched = users.find(u => u.email.toLowerCase() === cleanEmail);
    if (!matched) {
      await this.addAuditoriaLog({
        usuario: cleanEmail,
        role: 'UNKNOWN',
        data: new Date().toISOString().split('T')[0],
        hora: new Date().toLocaleTimeString('pt-BR'),
        ip: '127.0.0.1',
        acao: `[AUTH FALHA] Tentativa de login com e-mail não cadastrado (${cleanEmail}).`
      });
      throw new Error('Credenciais inválidas: e-mail ou senha incorretos.');
    }

    if (matched.ativo === false) {
      await this.addAuditoriaLog({
        usuario: matched.email,
        role: matched.role,
        data: new Date().toISOString().split('T')[0],
        hora: new Date().toLocaleTimeString('pt-BR'),
        ip: '127.0.0.1',
        filial_id: matched.filialId,
        acao: `[AUTH BLOQUEADA] Tentativa de login de conta INATIVA/PENDENTE (${matched.email}).`
      });
      throw new Error('Esta conta está INATIVA ou aguardando homologação administrativa da Sede.');
    }

    const credMap = getCredentialsMap();
    const expectedHash = credMap[cleanEmail];
    const providedHash = hashCredential(password, cleanEmail);

    if (!expectedHash || providedHash !== expectedHash) {
      await this.addAuditoriaLog({
        usuario: matched.email,
        role: matched.role,
        data: new Date().toISOString().split('T')[0],
        hora: new Date().toLocaleTimeString('pt-BR'),
        ip: '127.0.0.1',
        filial_id: matched.filialId,
        acao: `[AUTH FALHA] Senha incorreta ou credencial não registrada para ${matched.email}.`
      });
      throw new Error('Credenciais inválidas: e-mail ou senha incorretos.');
    }

    await this.addAuditoriaLog({
      usuario: matched.email,
      role: matched.role,
      data: new Date().toISOString().split('T')[0],
      hora: new Date().toLocaleTimeString('pt-BR'),
      ip: '127.0.0.1',
      filial_id: matched.filialId,
      acao: `[AUTH SUCESSO] Login autenticado para ${matched.email} (${matched.role}).`
    });

    return sanitizeUserPublic(matched);
  },

  async authenticateUser(
    email: string,
    password: string
  ): Promise<
    | { status: 'success'; user: User }
    | { status: '2fa_required'; tempToken: string; simulatedCode?: string }
  > {
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail || !password) {
      throw new Error('E-mail e senha são obrigatórios.');
    }

    // Primeiro verifica status local se conta já estiver no diretório local (ex.: desativada localmente em sandbox)
    const localUsers = await this.getUsers();
    const localMatch = localUsers.find(u => u.email.toLowerCase() === cleanEmail);
    if (localMatch && localMatch.ativo === false) {
      throw new Error('Esta conta está INATIVA ou aguardando homologação administrativa da Sede.');
    }

    if (typeof window !== 'undefined' && typeof fetch === 'function') {
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cleanEmail, password })
        });
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const data = await res.json();
          if (res.ok) {
            if (data.status === '2fa_required') {
              return {
                status: '2fa_required',
                tempToken: data.tempToken,
                simulatedCode: data.simulatedCode
              };
            }
            if (data.status === 'success' && data.user) {
              return { status: 'success', user: sanitizeUserPublic(data.user) };
            }
          } else if (res.status === 401 || res.status === 403 || res.status === 429) {
            throw new Error(data.error || 'E-mail ou senha incorretos.');
          }
        }
      } catch (err: any) {
        if (
          err?.message &&
          (err.message.includes('incorretos') ||
            err.message.includes('INATIVA') ||
            err.message.includes('bloquead') ||
            err.message.includes('Falha'))
        ) {
          throw err;
        }
        // Fallback estrito para autenticação local apenas quando offline/sem servidor HTTP
      }
    }

    const user = await this.authenticateLocalUser(cleanEmail, password);
    return { status: 'success', user };
  },

  async verify2faCode(tempToken: string, code: string): Promise<User> {
    const res = await fetch('/api/auth/verify-2fa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tempToken, code })
    });
    const data = await res.json();
    if (!res.ok || !data.user) {
      throw new Error(data.error || 'Código 2FA inválido ou expirado.');
    }
    return sanitizeUserPublic(data.user);
  },

  async changeLocalPassword(
    userId: string,
    currentPassword: string,
    newPassword: string
  ): Promise<void> {
    const users = await this.getUsers();
    const user = users.find(u => u.id === userId);
    if (!user) {
      throw new Error('Usuário não encontrado.');
    }
    if (
      !newPassword ||
      newPassword.length < 8 ||
      !/[A-Z]/.test(newPassword) ||
      !/[0-9]/.test(newPassword)
    ) {
      throw new Error(
        'Nova senha deve ter no mínimo 8 caracteres, uma letra maiúscula e um número.'
      );
    }

    const cleanEmail = user.email.toLowerCase();
    const credMap = getCredentialsMap();
    const expectedHash = credMap[cleanEmail];
    if (!expectedHash || hashCredential(currentPassword, cleanEmail) !== expectedHash) {
      throw new Error('Senha atual incorreta.');
    }

    credMap[cleanEmail] = hashCredential(newPassword, cleanEmail);
    setStored('st_user_credentials', credMap);

    await this.addAuditoriaLog({
      usuario: user.email,
      role: user.role,
      data: new Date().toISOString().split('T')[0],
      hora: new Date().toLocaleTimeString('pt-BR'),
      ip: '127.0.0.1',
      filial_id: user.filialId,
      acao: `[SENHA ALTERADA] Credencial atualizada com sucesso por ${user.email}.`
    });
  },

  // AUTH USER (FAIL-CLOSED — ZERO FALLBACK PRIVILEGIADO)
  async getUsuarioByAuthUid(uid: string): Promise<User | null> {
    if (!uid || !uid.trim()) return null;
    const users = await this.getUsers();
    const found = users.find(u => u.id === uid && u.ativo !== false);
    return found ? sanitizeUserPublic(found) : null;
  },

  async setTestCredential(email: string, password: string): Promise<void> {
    if (isProductionRuntime()) {
      throw new Error('Acesso negado: registro de credencial de teste bloqueado em produção.');
    }
    const cleanEmail = (email || '').trim().toLowerCase();
    const credMap = getCredentialsMap();
    credMap[cleanEmail] = hashCredential(password, cleanEmail);
    setStored('st_user_credentials', credMap);
  },

  async authenticateSandboxUser(email: string): Promise<User> {
    if (isProductionRuntime()) {
      throw new Error('Acesso negado: seleção rápida de perfil não é permitida em ambiente de produção.');
    }
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail || !PREVIEW_SANDBOX_ALLOWLIST.has(cleanEmail)) {
      throw new Error('Acesso negado: identidade não autorizada para acesso rápido de preview.');
    }

    if (typeof window !== 'undefined' && typeof fetch === 'function') {
      const res = await fetch('/api/auth/preview-sandbox-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail })
      });
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Acesso negado pelo servidor sandbox.');
        }
        if (data.user) {
          return sanitizeUserPublic(data.user);
        }
      }
      if (!res.ok) {
        throw new Error('Falha na validação sandbox no servidor.');
      }
    }

    const users = await this.getUsers();
    const matched = users.find(u => u.email.toLowerCase() === cleanEmail);
    if (!matched) {
      throw new Error('Usuário de teste não localizado.');
    }
    if (matched.ativo === false) {
      throw new Error('Esta conta de teste está inativa.');
    }
    return sanitizeUserPublic(matched);
  },

  subscribe(listener: Listener): () => void {
    return subscribeToDatabaseChanges(listener);
  },

  async isCompetenciaFechada(filialId: string, mes: string): Promise<boolean> {
    const [closed, prestacoes] = await Promise.all([
      this.getPeriodosEncerrados(filialId),
      this.getPrestacoes()
    ]);
    return isCompetenciaFechada(mes, filialId, closed, prestacoes);
  },

  async saveIgrejas(filiais: Filial[]): Promise<void> {
    setStored('st_filiais', filiais);
  },

  async ativarCongregacaoComSaldoTransportado(params: {
    unidadeId: string;
    competenciaInicio: string;
    saldoCaixa: number;
    saldoBanco: number;
    evidenciaTipo: string;
    evidenciaRef: string;
    evidenciaData: string;
    evidenciaUrl?: string;
    informadoPor?: string;
    parecer?: string;
    actor?: User;
  }): Promise<SaldoInicialCertificado> {
    if (params.actor && !isSedeTreasuryUser(params.actor)) {
      throw new Error(
        'Acesso negado: apenas Tesouraria da Sede pode ativar congregação com saldo inicial certificado.'
      );
    }
    const abertura: AberturaFinanceiraUnidade = {
      id: `ab_${params.unidadeId}_${params.competenciaInicio.replace('-', '_')}`,
      filialId: params.unidadeId,
      competencia: params.competenciaInicio,
      dataAbertura: params.evidenciaData || `${params.competenciaInicio}-01`,
      saldoInicialFisico: Number(params.saldoCaixa) || 0,
      saldoInicialBanco: Number(params.saldoBanco) || 0,
      saldoInicial: (Number(params.saldoCaixa) || 0) + (Number(params.saldoBanco) || 0),
      certificador: params.actor?.name || params.informadoPor || 'Tesouraria Sede',
      certificadorUid: params.actor?.id,
      certificadorRole: params.actor?.role || 'TESOUREIRO',
      origemFonte: 'SSOT_OFICIAL',
      documentoRef: params.evidenciaRef,
      observacoes: params.parecer
    };
    await this.saveAbertura(abertura, params.actor);
    return {
      id: abertura.id,
      filialId: params.unidadeId,
      competencia: params.competenciaInicio,
      saldoFisico: abertura.saldoInicialFisico || 0,
      saldoBanco: abertura.saldoInicialBanco || 0,
      certificador: abertura.certificador || '',
      certificadorUid: abertura.certificadorUid,
      certificadorRole: abertura.certificadorRole,
      origemFonte: abertura.origemFonte,
      hashCertificado: abertura.hashCertificado,
      dataCertificacao: abertura.dataAbertura || `${params.competenciaInicio}-01`,
      documentoRef: params.evidenciaRef,
      observacoes: params.parecer
    };
  },

  // RECEITAS / DESPESAS AUXILIARES
  async deleteReceita(id: string, actor?: User): Promise<boolean> {
    await this.retificarReceita(
      id,
      'Estorno solicitado via exclusão operacional',
      actor?.name || 'Sistema',
      undefined,
      actor
    );
    return true;
  },

  async cancelarDespesa(id: string, motivo: string, actor?: User): Promise<boolean> {
    await this.retificarDespesa(id, motivo, actor?.name || 'Sistema', undefined, actor);
    return true;
  },

  async updateDespesaComprovanteEstado(
    despesaId: string,
    novoEstado: ComprovanteEstado,
    options: {
      novoTipo?: ComprovanteTipo;
      comprovanteUrl?: string;
      comprovanteNome?: string;
      comprovantePath?: string;
      motivoDevolucao?: string;
      usuarioEmail?: string;
      usuarioRole?: string;
    } = {}
  ): Promise<Despesa | null> {
    const list = await this.getDespesas();
    const idx = list.findIndex(d => d.id === despesaId);
    if (idx === -1) return null;
    const updated: Despesa = {
      ...list[idx],
      comprovanteEstado: novoEstado,
      ...(options.novoTipo ? { comprovanteTipo: options.novoTipo } : {}),
      ...(options.comprovanteUrl ? { comprovanteUrl: options.comprovanteUrl } : {}),
      ...(options.comprovanteNome ? { comprovanteNome: options.comprovanteNome } : {}),
      ...(options.comprovantePath ? { comprovantePath: options.comprovantePath } : {}),
      ...(options.motivoDevolucao !== undefined ? { motivoDevolucao: options.motivoDevolucao } : {})
    };
    const next = [...list];
    next[idx] = updated;
    setStored('st_despesas', next);
    return updated;
  },

  async uploadComprovante(
    file: File,
    options?: {
      filialId?: string;
      despesaId?: string;
      registroId?: string;
      modulo?: string;
    }
  ): Promise<{ url: string; path: string; name: string }> {
    const path = `${options?.modulo || 'geral'}/${options?.filialId || 'SEDE'}/${Date.now()}_${file.name}`;
    let url = '';
    try {
      url = URL.createObjectURL(file);
    } catch {
      url = `local://comprovante/${path}`;
    }
    return { url, path, name: file.name };
  },

  async getSignedComprovanteUrl(pathOrUrl?: string, _expiresInSeconds = 900): Promise<string> {
    return pathOrUrl || '';
  },

  // CAIXA FÍSICO / CONTAS FINANCEIRAS / SESSÕES
  async getContasFinanceiras(filialId: string): Promise<any[]> {
    const all = getStored<Record<string, any[]>>('st_contas_financeiras', {});
    return all[filialId] || [];
  },

  async saveContasFinanceiras(
    filialId: string,
    items: any[],
    _currentUser?: User | null
  ): Promise<any[]> {
    const all = getStored<Record<string, any[]>>('st_contas_financeiras', {});
    all[filialId] = items;
    setStored('st_contas_financeiras', all);
    return items;
  },

  async getSessoesCaixa(filialId: string): Promise<any[]> {
    const all = getStored<Record<string, any[]>>('st_sessoes_caixa', {});
    return all[filialId] || [];
  },

  async saveSessoesCaixa(filialId: string, items: any[]): Promise<any[]> {
    const all = getStored<Record<string, any[]>>('st_sessoes_caixa', {});
    all[filialId] = items;
    setStored('st_sessoes_caixa', all);
    return items;
  },

  // PATRIMÔNIO ESTENDIDO
  async baixarPatrimonio(id: string, actor?: User): Promise<Patrimonio | null> {
    return this.updatePatrimonio(id, { situacao: 'Baixado' }, actor);
  },

  async getPatrimonioFotos(patrimonioId: string): Promise<PatrimonioFoto[]> {
    const all = getStored<Record<string, PatrimonioFoto[]>>('st_patrimonio_fotos', {});
    return all[patrimonioId] || [];
  },

  async addPatrimonioFoto(
    patrimonioId: string,
    filialId: string,
    file: File,
    criadoPor?: string
  ): Promise<PatrimonioFoto> {
    const up = await this.uploadComprovante(file, { filialId, modulo: 'patrimonio' });
    const all = getStored<Record<string, PatrimonioFoto[]>>('st_patrimonio_fotos', {});
    const foto: PatrimonioFoto = {
      id: `pf_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`,
      patrimonioId,
      url: up.url,
      storagePath: up.path,
      nome: up.name,
      uploadedBy: criadoPor,
      criadoEm: new Date().toISOString()
    };
    all[patrimonioId] = [foto, ...(all[patrimonioId] || [])];
    setStored('st_patrimonio_fotos', all);
    return foto;
  },

  async refreshPatrimonioSignedUrl(storagePath: string): Promise<string | null> {
    return storagePath || null;
  },

  async getInventarios(): Promise<InventarioAnual[]> {
    return getStored<InventarioAnual[]>('st_inventarios', []);
  },

  async updateInventario(
    idOrItem: string | InventarioAnual,
    updates?: Partial<InventarioAnual>
  ): Promise<InventarioAnual | null> {
    const list = await this.getInventarios();
    if (typeof idOrItem === 'string') {
      const idx = list.findIndex(i => i.id === idOrItem);
      if (idx === -1) return null;
      list[idx] = { ...list[idx], ...(updates || {}) };
      setStored('st_inventarios', list);
      return list[idx];
    }
    const idx = list.findIndex(i => i.id === idOrItem.id);
    if (idx === -1) {
      setStored('st_inventarios', [idOrItem, ...list]);
      return idOrItem;
    }
    list[idx] = { ...list[idx], ...idOrItem };
    setStored('st_inventarios', list);
    return list[idx];
  },

  // SOLICITAÇÕES DE RETIFICAÇÃO (L1/E1/L2)
  async getSolicitacoesRetificacao(filialId?: string): Promise<SolicitacaoRetificacao[]> {
    const list = getStored<SolicitacaoRetificacao[]>('st_solicitacoes_retificacao', [], true);
    return filialId ? list.filter(s => s.filialId === filialId) : list;
  },

  async addSolicitacaoRetificacao(
    sol: Omit<SolicitacaoRetificacao, 'id'> | Omit<SolicitacaoRetificacao, 'id' | 'dataSolicitacao' | 'status'>,
    _actor?: User
  ): Promise<SolicitacaoRetificacao> {
    const list = await this.getSolicitacoesRetificacao();
    const created: SolicitacaoRetificacao = {
      ...sol,
      id: `sol_ret_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`,
      status: 'PENDENTE',
      dataSolicitacao: (sol as Partial<SolicitacaoRetificacao>).dataSolicitacao || new Date().toISOString()
    };
    setStored('st_solicitacoes_retificacao', [created, ...list]);
    return created;
  },

  async updateSolicitacaoRetificacao(
    id: string,
    updates: Partial<SolicitacaoRetificacao>
  ): Promise<SolicitacaoRetificacao | null> {
    const list = await this.getSolicitacoesRetificacao();
    const idx = list.findIndex(s => s.id === id);
    if (idx === -1) return null;
    list[idx] = { ...list[idx], ...updates };
    setStored('st_solicitacoes_retificacao', list);
    return list[idx];
  },

  async autorizarSolicitacaoRetificacao(
    _prestacaoId: string,
    solicitacaoId: string,
    aprovador: { name: string; role: string }
  ): Promise<void> {
    await this.updateSolicitacaoRetificacao(solicitacaoId, {
      status: 'APROVADA',
      analisadoPorNome: aprovador.name,
      analisadoPorCargo: aprovador.role,
      dataAnalise: new Date().toISOString()
    });
  },

  // MOVIMENTAÇÕES DE CUSTÓDIA (MESCLA COMPATÍVEL COM TRANSFERENCIAS INTERNAS)
  async getMovimentacoesCustodia(filialId?: string): Promise<MovimentacaoCustodia[]> {
    const list = getStored<TransferenciaCustodia[]>('st_transferencias_custodia', [], true);
    const mapped: MovimentacaoCustodia[] = list.map(t => ({
      id: t.id,
      filialId: t.filialId,
      data: t.data,
      origem: t.origem,
      destino: t.destino,
      valor: t.valor,
      descricao: t.descricao,
      status: t.cancelado ? 'CANCELADO' : 'EFETIVADO',
      criadoPor: t.criadoPor,
      criadoEm: t.criadoEm
    }));
    return filialId ? mapped.filter(m => m.filialId === filialId) : mapped;
  },

  async addMovimentacaoCustodia(
    item: Omit<MovimentacaoCustodia, 'id' | 'criadoEm'> | MovimentacaoCustodia,
    actor?: User
  ): Promise<MovimentacaoCustodia> {
    const created = await this.addTransferenciaCustodia(
      {
        filialId: item.filialId,
        data: item.data,
        origem: item.origem as 'CAIXA_FISICO' | 'CONTA_BANCARIA',
        destino: item.destino as 'CAIXA_FISICO' | 'CONTA_BANCARIA',
        valor: item.valor,
        descricao: item.descricao,
        criadoPor: item.criadoPor
      },
      actor
    );
    return {
      ...item,
      id: created.id,
      criadoEm: created.criadoEm
    };
  },

  async cancelarMovimentacaoCustodia(
    id: string,
    motivo: string,
    usuarioNome: string,
    _usuarioCargo: string
  ): Promise<boolean> {
    const list = await this.getTransferenciasCustodia();
    const idx = list.findIndex(t => t.id === id);
    if (idx === -1) return false;
    list[idx] = {
      ...list[idx],
      cancelado: true,
      motivoRetificacao: motivo,
      statusContabil: 'CANCELADO'
    };
    setStored('st_transferencias_custodia', list);
    await this.addAuditoriaLog({
      usuario: usuarioNome,
      role: _usuarioCargo,
      data: new Date().toISOString().split('T')[0],
      hora: new Date().toLocaleTimeString('pt-BR'),
      ip: '127.0.0.1',
      filial_id: list[idx].filialId,
      acao: `[CANCELAMENTO CUSTÓDIA] Transferência ${id} cancelada por ${usuarioNome}. Motivo: ${motivo}`
    });
    return true;
  },

  // FECHAMENTOS DE CULTO
  async getFechamentosCulto(filialId?: string): Promise<FechamentoCulto[]> {
    const list = getStored<FechamentoCulto[]>('st_fechamentos_culto', []);
    return filialId ? list.filter(f => f.filialId === filialId) : list;
  },

  async criarOuConferirFechamentoCulto(params: {
    filialId: string;
    data: string;
    identificacaoCulto: string;
    valorDinheiro: number;
    valorPix: number;
    observacoes?: string;
    fechadoPorId: string;
    fechadoPorNome: string;
    fechadoPorCargo?: string;
    validadoImediatamente?: boolean;
  }): Promise<{ fechamento: FechamentoCulto }> {
    const list = await this.getFechamentosCulto();
    const fechado: FechamentoCulto = {
      id: `fc_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`,
      filialId: params.filialId,
      data: params.data,
      culto: params.identificacaoCulto,
      identificacaoCulto: params.identificacaoCulto,
      valorFisico: params.valorDinheiro,
      valorDinheiro: params.valorDinheiro,
      valorBanco: params.valorPix,
      valorPix: params.valorPix,
      total: params.valorDinheiro + params.valorPix,
      valorTotal: params.valorDinheiro + params.valorPix,
      responsavel: params.fechadoPorNome,
      fechadoPorNome: params.fechadoPorNome,
      status: params.validadoImediatamente ? 'VALIDADO' : 'PENDENTE_CONFERENCIA',
      observacao: params.observacoes,
      observacoes: params.observacoes,
      criadoEm: new Date().toISOString()
    };
    setStored('st_fechamentos_culto', [fechado, ...list]);
    return { fechamento: fechado };
  },

  async validarFechamentoCulto(
    id: string,
    validador: { usuarioId: string; usuarioNome: string; usuarioCargo?: string }
  ): Promise<FechamentoCulto> {
    const list = await this.getFechamentosCulto();
    const idx = list.findIndex(f => f.id === id);
    if (idx === -1) throw new Error('Fechamento de culto não localizado.');
    list[idx] = {
      ...list[idx],
      status: 'VALIDADO',
      conferidoPor: validador.usuarioNome,
      validadoPorNome: validador.usuarioNome
    };
    setStored('st_fechamentos_culto', list);
    return list[idx];
  },

  // REPASSES, EXCEÇÕES E CRÉDITOS
  async getExcecoesRepasse(igrejaId?: string): Promise<ExcecaoRepasse[]> {
    const list = getStored<ExcecaoRepasse[]>('st_excecoes_repasse', [], true);
    return igrejaId ? list.filter(e => (e.igrejaId || e.filialId) === igrejaId) : list;
  },

  async saveExcecaoRepasse(
    excecao: Omit<ExcecaoRepasse, 'id' | 'autorizadoPor' | 'autorizadoPorUid' | 'autorizadoPorRole' | 'dataAutorizacao' | 'status'>,
    actor: User
  ): Promise<ExcecaoRepasse> {
    if (!actor || !isSedeTreasuryUser(actor)) {
      throw new Error('Acesso negado (Regra Mestra de Segurança): apenas a Tesouraria/Presidência da Sede pode autorizar exceção ou isenção de repasse.');
    }
    const doc = (excecao.documentoRef || excecao.atoAutorizativo || '').trim();
    const motivo = (excecao.motivo || excecao.motivoExcepcional || '').trim();
    if (!doc) {
      throw new Error('Documento autorizativo ou número de ata é obrigatório para exceção de repasse.');
    }
    if (!motivo) {
      throw new Error('Motivo institucional formal é obrigatório para exceção de repasse.');
    }
    const list = await this.getExcecoesRepasse();
    const created: ExcecaoRepasse = {
      ...excecao,
      id: `exc_${Date.now()}`,
      documentoRef: doc,
      atoAutorizativo: doc,
      motivo,
      motivoExcepcional: motivo,
      autorizadoPor: actor.name,
      autorizadoPorNome: actor.name,
      autorizadoPorUid: actor.id,
      autorizadoPorRole: actor.role,
      dataAutorizacao: new Date().toISOString(),
      status: 'AUTORIZADA'
    };
    setStored('st_excecoes_repasse', [created, ...list]);
    await this.addAuditoriaLog({
      usuario: actor.name,
      role: actor.role,
      data: new Date().toISOString().split('T')[0],
      hora: new Date().toLocaleTimeString('pt-BR'),
      ip: '127.0.0.1',
      filial_id: created.igrejaId || created.filialId,
      acao: `[EXCEÇÃO REPASSE AUTORIZADA] Filial ${created.filialId} • Alíquota ${created.aliquotaExcepcional ?? created.percentualEspecial ?? (created.isento ? 0 : 30)}% • Doc: ${doc}`
    });
    return created;
  },

  async revogarExcecaoRepasse(id: string, actor: User): Promise<void> {
    if (!actor || !isSedeTreasuryUser(actor)) {
      throw new Error('Acesso negado: apenas a Tesouraria/Presidência da Sede pode revogar exceções de repasse.');
    }
    const list = await this.getExcecoesRepasse();
    const updated = list.map(e => (e.id === id ? { ...e, status: 'REVOGADA' } : e));
    setStored('st_excecoes_repasse', updated);
    await this.addAuditoriaLog({
      usuario: actor.name,
      role: actor.role,
      data: new Date().toISOString().split('T')[0],
      hora: new Date().toLocaleTimeString('pt-BR'),
      ip: '127.0.0.1',
      acao: `[EXCEÇÃO REPASSE REVOGADA] Registro ${id}`
    });
  },

  async getRepassesInstitucionaisRecebidos(
    mesReferencia?: string
  ): Promise<RepasseInstitucionalRecebido[]> {
    const list = getStored<RepasseInstitucionalRecebido[]>('st_repasses_recebidos', [], true);
    return mesReferencia ? list.filter(r => r.mesReferencia === mesReferencia) : list;
  },

  async confirmarRecebimentoRepasseInstitucional(params: {
    filialOrigemId: string;
    filialOrigemNome: string;
    mesReferencia: string;
    valor: number;
    meio: MeioFinanceiro;
    usuarioId: string;
    usuarioNome: string;
    usuarioRole: UserRole;
    dataExecucao?: string;
    parecer?: string;
  }): Promise<RepasseInstitucionalRecebido> {
    if (params.usuarioRole !== 'TESOUREIRO' && params.usuarioRole !== 'SEGUNDO_TESOUREIRO' && params.usuarioRole !== 'PASTOR' && params.usuarioRole !== 'ADMIN') {
      throw new Error('Acesso negado: perfil não autorizado a confirmar recebimento de repasse.');
    }
    const list = await this.getRepassesInstitucionaisRecebidos();
    const created: RepasseInstitucionalRecebido = {
      id: `rep_${Date.now()}`,
      filialId: params.filialOrigemId,
      filialOrigemId: params.filialOrigemId,
      filialOrigemNome: params.filialOrigemNome,
      mesReferencia: params.mesReferencia,
      valor: params.valor,
      dataRecebimento: params.dataExecucao || new Date().toISOString().split('T')[0],
      meioFinanceiro: params.meio,
      confirmadoPor: params.usuarioNome,
      confirmadoPorNome: params.usuarioNome,
      parecer: params.parecer,
      status: 'CONFIRMADO'
    };
    setStored('st_repasses_recebidos', [created, ...list]);
    return created;
  },

  async executarRepassePendente(params: {
    filialId: string;
    mesReferencia: string;
    valor: number;
    meio: MeioFinanceiro;
    actor?: User;
    usuarioNome?: string;
  }): Promise<{ despesa: Despesa }> {
    const despesa = await this.addDespesa(
      {
        filialId: params.filialId,
        data: `${params.mesReferencia}-15`,
        categoria: 'Repasse Institucional à Sede',
        subcategoria: 'Repasse 30%',
        descricao: `Repasse institucional ref. ${params.mesReferencia}`,
        valor: params.valor,
        formaPagamento: params.meio === 'CONTA_BANCARIA' ? 'PIX' : 'Dinheiro',
        meioFinanceiro: params.meio,
        status: 'Efetivado',
        criadoPor: params.actor?.name || params.usuarioNome || 'Tesouraria'
      },
      params.actor
    );
    return { despesa };
  },

  async getCreditosRepasseFilial(igrejaId: string): Promise<any[]> {
    const all = getStored<Record<string, any[]>>('st_creditos_repasse', {});
    return all[igrejaId] || [];
  },

  async getMovimentacoesCreditoRepasseFilial(igrejaId: string): Promise<Array<any>> {
    const all = getStored<Record<string, any[]>>('st_movs_credito_repasse', {});
    return all[igrejaId] || [];
  },

  async consumirCreditosRepasseFilial(dto: {
    igrejaId: string;
    competenciaConsumo: string;
    valorAConsumir: number;
  }): Promise<{ consumido: number }> {
    const all = getStored<Record<string, any[]>>('st_movs_credito_repasse', {});
    const mov = {
      id: `cred_cons_${Date.now()}`,
      tipo: 'CONSUMO',
      competenciaAfetada: dto.competenciaConsumo,
      valor: dto.valorAConsumir,
      data: new Date().toISOString()
    };
    all[dto.igrejaId] = [mov, ...(all[dto.igrejaId] || [])];
    setStored('st_movs_credito_repasse', all);
    return { consumido: dto.valorAConsumir };
  },

  // TRANSFERÊNCIAS EMERGENCIAIS SEDE <-> FILIAL
  async determinarTransferenciaEmergencial(dados: {
    filialId: string;
    valor: number;
    finalidade: string;
    instrucoesSede?: string;
    determinadoPorId: string;
    determinadoPorNome: string;
    determinadoPorCargo: string;
  }): Promise<TransferenciaEmergencialSede> {
    const list = await this.getTransferenciasEmergenciais();
    const item: TransferenciaEmergencialSede = {
      id: `te_${Date.now()}`,
      filialId: dados.filialId,
      filialOrigemId: 'SEDE',
      filialDestinoId: dados.filialId,
      valor: dados.valor,
      status: 'DETERMINADA',
      data: new Date().toISOString().split('T')[0],
      finalidade: dados.finalidade,
      motivo: dados.finalidade,
      instrucoesSede: dados.instrucoesSede,
      determinadoPorNome: dados.determinadoPorNome,
      criadoEm: new Date().toISOString()
    };
    setStored('st_transferencias_emergenciais', [item, ...list]);
    return item;
  },

  async criarSolicitacaoTransferenciaEmergencial(dados?: {
    filialId?: string;
    valor?: number;
    finalidade?: string;
    origem?: 'CAIXA_FISICO' | 'CONTA_BANCARIA';
    solicitadoPorNome?: string;
  }): Promise<TransferenciaEmergencialSede> {
    const list = await this.getTransferenciasEmergenciais();
    const item: TransferenciaEmergencialSede = {
      id: `te_sol_${Date.now()}`,
      filialId: dados?.filialId || 'SEDE',
      filialOrigemId: dados?.filialId || 'SEDE',
      valor: Number(dados?.valor) || 0,
      status: 'SOLICITADA',
      data: new Date().toISOString().split('T')[0],
      finalidade: dados?.finalidade || 'Solicitação emergencial',
      motivo: dados?.finalidade,
      origem: dados?.origem,
      solicitadoPorNome: dados?.solicitadoPorNome,
      criadoEm: new Date().toISOString()
    };
    setStored('st_transferencias_emergenciais', [item, ...list]);
    return item;
  },

  async aprovarSolicitacaoTransferenciaEmergencial(
    id: string,
    params: { usuarioNome: string; parecer?: string }
  ): Promise<TransferenciaEmergencialSede> {
    const list = await this.getTransferenciasEmergenciais();
    const idx = list.findIndex((t: any) => t.id === id);
    if (idx === -1) throw new Error('Transferência emergencial não encontrada.');
    list[idx] = { ...list[idx], status: 'APROVADA', aprovadoPor: params.usuarioNome };
    setStored('st_transferencias_emergenciais', list);
    return list[idx];
  },

  async recusarSolicitacaoTransferenciaEmergencial(
    id: string,
    params: { motivoRecusa: string }
  ): Promise<TransferenciaEmergencialSede> {
    const list = await this.getTransferenciasEmergenciais();
    const idx = list.findIndex((t: any) => t.id === id);
    if (idx === -1) throw new Error('Transferência emergencial não encontrada.');
    list[idx] = { ...list[idx], status: 'RECUSADA', motivo: params.motivoRecusa };
    setStored('st_transferencias_emergenciais', list);
    return list[idx];
  },

  async executarTransferenciaEmergencial(
    id: string,
    _params: { comprovanteUrl?: string; comprovanteNome?: string }
  ): Promise<{ transferencia: TransferenciaEmergencialSede }> {
    const list = await this.getTransferenciasEmergenciais();
    const idx = list.findIndex((t: any) => t.id === id);
    if (idx === -1) throw new Error('Transferência emergencial não encontrada.');
    list[idx] = { ...list[idx], status: 'EFETIVADA' };
    setStored('st_transferencias_emergenciais', list);
    return { transferencia: list[idx] };
  },

  async efetivarTransferenciaEmergencial(
    id: string,
    params: { comprovanteUrl?: string; comprovanteNome?: string }
  ): Promise<{ transferencia: TransferenciaEmergencialSede }> {
    return this.executarTransferenciaEmergencial(id, params);
  },

  async confirmarRecebimentoTransferenciaEmergencial(
    id: string,
    _params: { usuarioNome: string }
  ): Promise<TransferenciaEmergencialSede> {
    const list = await this.getTransferenciasEmergenciais();
    const idx = list.findIndex((t: any) => t.id === id);
    if (idx === -1) throw new Error('Transferência emergencial não encontrada.');
    list[idx] = { ...list[idx], status: 'CONCLUIDA' };
    setStored('st_transferencias_emergenciais', list);
    return list[idx];
  },

  // FECHAMENTOS DE UNIDADE
  async fecharCompetenciaUnidade(params: {
    unidadeId: string;
    competencia: string;
    fechadoPor: string;
    saldoInicialTransportado?: number;
    composicaoCustodiaFinal?: { caixa: number; banco: number };
  }): Promise<FechamentoFinanceiroUnidade> {
    const list = getStored<FechamentoFinanceiroUnidade[]>('st_fechamentos_unidade', [], true);
    const fech: FechamentoFinanceiroUnidade = {
      id: `FECH-${params.unidadeId}-${params.competencia.replace('-', '')}-v1`,
      unidadeId: params.unidadeId,
      competencia: params.competencia,
      versao: 1,
      vigente: true,
      saldoInicialTransportado: params.saldoInicialTransportado ?? 0,
      totalEntradas: 0,
      totalSaidas: 0,
      saldoFinalApurado:
        (params.composicaoCustodiaFinal?.caixa ?? 0) + (params.composicaoCustodiaFinal?.banco ?? 0),
      statusFechamento: 'FECHADO',
      composicaoCustodiaFinal: params.composicaoCustodiaFinal,
      fechadoEm: new Date().toISOString(),
      fechadoPor: params.fechadoPor
    };
    setStored('st_fechamentos_unidade', [fech, ...list.filter(f => !(f.unidadeId === params.unidadeId && f.competencia === params.competencia))]);
    return fech;
  },

  async retificarFechamentoUnidade(params: {
    unidadeId: string;
    competencia: string;
    alteradoPor: string;
    motivo: string;
  }): Promise<FechamentoFinanceiroUnidade> {
    const list = getStored<FechamentoFinanceiroUnidade[]>('st_fechamentos_unidade', [], true);
    const cur = list.find(f => f.unidadeId === params.unidadeId && f.competencia === params.competencia && f.vigente);
    const novaVersao = (cur?.versao || 0) + 1;
    const novo: FechamentoFinanceiroUnidade = {
      ...(cur || {
        id: `FECH-${params.unidadeId}-${params.competencia.replace('-', '')}-v${novaVersao}`,
        unidadeId: params.unidadeId,
        competencia: params.competencia,
        saldoInicialTransportado: 0,
        totalEntradas: 0,
        totalSaidas: 0,
        saldoFinalApurado: 0
      }),
      id: `FECH-${params.unidadeId}-${params.competencia.replace('-', '')}-v${novaVersao}`,
      versao: novaVersao,
      vigente: true,
      statusFechamento: 'FECHADO',
      motivoRetificacao: params.motivo,
      fechadoPor: params.alteradoPor,
      fechadoEm: new Date().toISOString()
    };
    setStored('st_fechamentos_unidade', [
      novo,
      ...list.map(f =>
        f.unidadeId === params.unidadeId && f.competencia === params.competencia
          ? { ...f, vigente: false }
          : f
      )
    ]);
    return novo;
  },

  async registrarVistoPresidenteSede(params: {
    competencia: string;
    usuario: string;
    papel: string;
  }): Promise<FechamentoFinanceiroUnidade> {
    const list = getStored<FechamentoFinanceiroUnidade[]>('st_fechamentos_unidade', [], true);
    const idx = list.findIndex(f => f.unidadeId === 'SEDE' && f.competencia === params.competencia && f.vigente);
    if (idx === -1) throw new Error('Fechamento vigente da Sede não localizado.');
    list[idx] = {
      ...list[idx],
      vistoPresidente: {
        usuario: params.usuario,
        papel: params.papel,
        dataHora: new Date().toISOString(),
        hashFechamento: list[idx].hashIntegridade || ''
      },
      statusGovernancaSede: 'AGUARDANDO_CONSELHO_FISCAL'
    };
    setStored('st_fechamentos_unidade', list);
    return list[idx];
  },

  async registrarParecerConselhoFiscalSede(params: {
    competencia: string;
    situacao: 'FAVORAVEL' | 'FAVORAVEL_COM_RESSALVAS' | 'DEVOLVIDO';
    usuario: string;
    papel: string;
    observacoes?: string;
  }): Promise<FechamentoFinanceiroUnidade> {
    const list = getStored<FechamentoFinanceiroUnidade[]>('st_fechamentos_unidade', [], true);
    const idx = list.findIndex(f => f.unidadeId === 'SEDE' && f.competencia === params.competencia && f.vigente);
    if (idx === -1) throw new Error('Fechamento vigente da Sede não localizado.');
    list[idx] = {
      ...list[idx],
      parecerConselhoFiscal: {
        situacao: params.situacao,
        usuario: params.usuario,
        papel: params.papel,
        dataHora: new Date().toISOString(),
        observacoes: params.observacoes,
        hashFechamento: list[idx].hashIntegridade || ''
      },
      statusGovernancaSede:
        params.situacao === 'FAVORAVEL'
          ? 'HOMOLOGADO'
          : params.situacao === 'FAVORAVEL_COM_RESSALVAS'
          ? 'HOMOLOGADO_COM_RESSALVAS'
          : 'DEVOLVIDO_CORRECAO'
    };
    setStored('st_fechamentos_unidade', list);
    return list[idx];
  }
};
