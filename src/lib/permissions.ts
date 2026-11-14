import { PrestacaoContas, User } from '../types';

export enum Permission {
  AUDIT_VIEW = 'AUDIT_VIEW',
  SETTINGS_USERS = 'SETTINGS_USERS',
  SETTINGS_INSTITUICAO = 'SETTINGS_INSTITUICAO',
  SETTINGS_SUPABASE = 'SETTINGS_SUPABASE',
  SETTINGS_SYSTEM = 'SETTINGS_SYSTEM',
  LANCAR_RECEITA = 'LANCAR_RECEITA',
  RETIFICAR_RECEITA = 'RETIFICAR_RECEITA',
  LANCAR_DESPESA = 'LANCAR_DESPESA',
  RETIFICAR_DESPESA = 'RETIFICAR_DESPESA',
  TRANSFERIR_CUSTODIA = 'TRANSFERIR_CUSTODIA',
  GERIR_CONTAS_PAGAR = 'GERIR_CONTAS_PAGAR',
  APURAR_CULTO_GERAR = 'APURAR_CULTO_GERAR',
  APURAR_CULTO_CONFERIR = 'APURAR_CULTO_CONFERIR',
  GERIR_PATRIMONIO = 'GERIR_PATRIMONIO',
  SUBMETER_PRESTACAO = 'SUBMETER_PRESTACAO',
  DAR_CIENCIA_DIRIGENTE = 'DAR_CIENCIA_DIRIGENTE',
  DEVOLVER_PRESTACAO_CORRECAO = 'DEVOLVER_PRESTACAO_CORRECAO',
  HOMOLOGAR_PRESTACAO_SEDE = 'HOMOLOGAR_PRESTACAO_SEDE',
  CONFERIR_CONTABILIDADE = 'CONFERIR_CONTABILIDADE',
}

export function isSedeTreasuryUser(user: User | null): boolean {
  if (!user || user.ativo === false) return false;
  return (
    user.filialId === 'SEDE' &&
    (user.role === 'TESOUREIRO' || user.role === 'SEGUNDO_TESOUREIRO')
  );
}

export function canAccessFilialData(user: User | null, filialId?: string | null): boolean {
  if (!user || user.ativo === false) return false;
  if (user.filialId === 'SEDE') return true;
  if (!filialId || filialId === 'all') return false;
  return user.filialId === filialId;
}

export function can(user: User | null, permission: Permission): boolean {
  if (!user || user.ativo === false) return false;

  switch (user.role) {
    case 'ADMIN':
      // ADMIN (TI) gerencia usuários, sistema, auditoria e infraestrutura.
      // Sem movimentações financeiras operacionais e sem homologação de prestações.
      return (
        permission === Permission.AUDIT_VIEW ||
        permission === Permission.SETTINGS_USERS ||
        permission === Permission.SETTINGS_INSTITUICAO ||
        permission === Permission.SETTINGS_SUPABASE ||
        permission === Permission.SETTINGS_SYSTEM ||
        permission === Permission.CONFERIR_CONTABILIDADE
      );

    case 'PASTOR':
      if (user.filialId === 'SEDE') {
        return (
          permission === Permission.AUDIT_VIEW ||
          permission === Permission.SETTINGS_USERS ||
          permission === Permission.CONFERIR_CONTABILIDADE
        );
      }
      return (
        permission === Permission.SETTINGS_USERS ||
        permission === Permission.CONFERIR_CONTABILIDADE
      );

    case 'TESOUREIRO':
    case 'SEGUNDO_TESOUREIRO':
      if (user.filialId === 'SEDE') {
        return (
          permission === Permission.LANCAR_RECEITA ||
          permission === Permission.RETIFICAR_RECEITA ||
          permission === Permission.LANCAR_DESPESA ||
          permission === Permission.RETIFICAR_DESPESA ||
          permission === Permission.TRANSFERIR_CUSTODIA ||
          permission === Permission.GERIR_CONTAS_PAGAR ||
          permission === Permission.APURAR_CULTO_GERAR ||
          permission === Permission.APURAR_CULTO_CONFERIR ||
          permission === Permission.GERIR_PATRIMONIO ||
          permission === Permission.SUBMETER_PRESTACAO ||
          permission === Permission.DEVOLVER_PRESTACAO_CORRECAO ||
          permission === Permission.HOMOLOGAR_PRESTACAO_SEDE ||
          permission === Permission.CONFERIR_CONTABILIDADE
        );
      }
      // Tesoureiro e 2º Tesoureiro da Congregação (filialId !== 'SEDE'):
      // Mesmo nível operacional local; vedado lançar/retificar receitas, gerar receitas em apuração de culto e homologar prestações.
      return (
        permission === Permission.LANCAR_DESPESA ||
        permission === Permission.RETIFICAR_DESPESA ||
        permission === Permission.TRANSFERIR_CUSTODIA ||
        permission === Permission.GERIR_CONTAS_PAGAR ||
        permission === Permission.APURAR_CULTO_CONFERIR ||
        permission === Permission.GERIR_PATRIMONIO ||
        permission === Permission.SUBMETER_PRESTACAO ||
        permission === Permission.CONFERIR_CONTABILIDADE
      );

    case 'DIRIGENTE_LOCAL':
      // Somente leitura/inspeção, ciência obrigatória e devolução para correção.
      // Zerado de operações financeiras, lançamento/retificação, submissão e patrimônio.
      return (
        permission === Permission.DAR_CIENCIA_DIRIGENTE ||
        permission === Permission.DEVOLVER_PRESTACAO_CORRECAO ||
        permission === Permission.CONFERIR_CONTABILIDADE
      );

    default:
      return false;
  }
}

export function canSubmeterPrestacao(
  user: User | null,
  filialId: string
): { allowed: boolean; reason?: string } {
  if (!user || user.ativo === false) {
    return { allowed: false, reason: 'Usuário inativo ou não autenticado.' };
  }
  if (!can(user, Permission.SUBMETER_PRESTACAO)) {
    return {
      allowed: false,
      reason: 'Apenas Tesoureiro ou 2º Tesoureiro autorizado podem submeter prestação de contas.'
    };
  }
  if (user.filialId !== 'SEDE' && user.filialId !== filialId) {
    return {
      allowed: false,
      reason: 'Operador local só pode submeter prestação da própria congregação.'
    };
  }
  return { allowed: true };
}

export function canDarCienciaDirigente(
  user: User | null,
  prestacao: PrestacaoContas
): { allowed: boolean; reason?: string } {
  if (!user || user.ativo === false) {
    return { allowed: false, reason: 'Usuário inativo ou não autenticado.' };
  }
  if (user.role !== 'DIRIGENTE_LOCAL') {
    return {
      allowed: false,
      reason: 'Ciência obrigatória é exclusiva do Dirigente Local da congregação.'
    };
  }
  if (user.filialId !== prestacao.filialId) {
    return {
      allowed: false,
      reason: 'Dirigente Local só pode dar ciência para a própria congregação.'
    };
  }
  if (
    prestacao.vistoDirigenteLocal ||
    prestacao.governancaDirigente?.cienciaStatus === 'Ciência Concedida'
  ) {
    return {
      allowed: false,
      reason: 'Ciência do Dirigente Local já concedida para esta prestação.'
    };
  }
  if (prestacao.status === 'Aprovado' || prestacao.status === 'Homologada') {
    return {
      allowed: false,
      reason: 'Prestação já homologada pela Sede.'
    };
  }
  if (
    (prestacao.enviadoPorUid && prestacao.enviadoPorUid === user.id) ||
    (prestacao.enviadoPor && prestacao.enviadoPor === user.name)
  ) {
    return {
      allowed: false,
      reason: 'Segregação de funções: quem submeteu a prestação não pode conceder ciência como Dirigente.'
    };
  }
  return { allowed: true };
}

export function canDevolverPrestacao(
  user: User | null,
  prestacao: PrestacaoContas
): { allowed: boolean; reason?: string } {
  if (!user || user.ativo === false) {
    return { allowed: false, reason: 'Usuário inativo ou não autenticado.' };
  }
  if (!can(user, Permission.DEVOLVER_PRESTACAO_CORRECAO)) {
    return {
      allowed: false,
      reason: 'Perfil atual não possui autorização para devolver prestação para correção.'
    };
  }
  if (prestacao.status === 'Aprovado' || prestacao.status === 'Homologada') {
    return {
      allowed: false,
      reason: 'Não é possível devolver uma prestação já homologada pela Sede.'
    };
  }
  if (user.role === 'DIRIGENTE_LOCAL' && user.filialId !== prestacao.filialId) {
    return {
      allowed: false,
      reason: 'Dirigente Local só pode devolver prestação da própria congregação.'
    };
  }
  if (
    (prestacao.enviadoPorUid && prestacao.enviadoPorUid === user.id) ||
    (prestacao.enviadoPor && prestacao.enviadoPor === user.name)
  ) {
    return {
      allowed: false,
      reason: 'Segregação de funções: quem submeteu a prestação não pode devolvê-la.'
    };
  }
  return { allowed: true };
}

export function canHomologarPrestacao(
  user: User | null,
  prestacao: PrestacaoContas
): { allowed: boolean; reason?: string } {
  if (!user || user.ativo === false) {
    return { allowed: false, reason: 'Usuário inativo ou não autenticado.' };
  }
  if (!isSedeTreasuryUser(user)) {
    return {
      allowed: false,
      reason: 'Homologação exclusiva da Tesouraria da Sede (TESOUREIRO ou SEGUNDO_TESOUREIRO vinculado à SEDE).'
    };
  }
  if (prestacao.status === 'Aprovado' || prestacao.status === 'Homologada') {
    return {
      allowed: false,
      reason: 'Esta prestação já foi homologada anteriormente.'
    };
  }
  const temCienciaDirigente = Boolean(
    prestacao.vistoDirigenteLocal ||
      prestacao.governancaDirigente?.cienciaStatus === 'Ciência Concedida'
  );
  if (!temCienciaDirigente) {
    return {
      allowed: false,
      reason: 'Homologação bloqueada: ciência obrigatória do Dirigente Local ainda pendente.'
    };
  }
  const mesmoSubmissor =
    (prestacao.enviadoPorUid && prestacao.enviadoPorUid === user.id) ||
    (prestacao.enviadoPor && prestacao.enviadoPor === user.name);
  const mesmoDirigente =
    (prestacao.vistoPorUid && prestacao.vistoPorUid === user.id) ||
    (prestacao.governancaDirigente?.dirigenteUid &&
      prestacao.governancaDirigente.dirigenteUid === user.id) ||
    (prestacao.governancaDirigente?.dirigenteNome &&
      prestacao.governancaDirigente.dirigenteNome === user.name);

  if (mesmoSubmissor || mesmoDirigente) {
    return {
      allowed: false,
      reason: 'Segregação de funções: o mesmo usuário que submeteu ou concedeu ciência não pode homologar a prestação.'
    };
  }
  return { allowed: true };
}

export function getAllowedTabs(user: User | null): string[] {
  if (!user || user.ativo === false) return [];

  if (user.role === 'TESOUREIRO' || user.role === 'SEGUNDO_TESOUREIRO') {
    if (user.filialId === 'SEDE') {
      return [
        'tesouraria-facil',
        'dashboard',
        'receitas',
        'despesas',
        'caixas',
        'dizimistas',
        'patrimonio',
        'prestacoes',
        'relatorios',
        'conciliacao',
        'fluxo-projetado',
        'orcamento',
        'projecao-ia',
        'contas-pagar',
        'pwa',
      ];
    }
    // Tesoureiro e 2º Tesoureiro da Congregação: Tesouraria Fácil, Prestação de Contas e Relatórios da própria unidade.
    return ['tesouraria-facil', 'prestacoes', 'relatorios'];
  }

  if (user.role === 'DIRIGENTE_LOCAL') {
    return ['tesouraria-facil', 'prestacoes', 'relatorios'];
  }

  if (user.role === 'ADMIN') {
    if (user.filialId !== 'SEDE') return [];
    return [
      'tesouraria-facil',
      'dashboard',
      'prestacoes',
      'relatorios',
      'usuarios',
      'auditoria',
      'configuracoes',
      'supabase',
    ];
  }

  if (user.role === 'PASTOR') {
    if (user.filialId === 'SEDE') {
      return [
        'tesouraria-facil',
        'dashboard',
        'prestacoes',
        'relatorios',
        'usuarios',
        'auditoria',
      ];
    }
    return ['tesouraria-facil', 'prestacoes', 'relatorios', 'usuarios'];
  }

  return [];
}

export function canAccessTab(user: User | null, tabId: string): boolean {
  if (!user || user.ativo === false) return false;
  return getAllowedTabs(user).includes(tabId);
}

export function resolveDefaultTab(user: User | null): string {
  const allowed = getAllowedTabs(user);
  if (allowed.includes('tesouraria-facil')) return 'tesouraria-facil';
  return allowed[0] || 'tesouraria-facil';
}
