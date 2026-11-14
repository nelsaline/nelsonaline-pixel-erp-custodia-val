import { describe, it, expect, beforeEach, beforeAll, afterAll } from 'vitest';
import http from 'http';
import app, { setSupabaseAdmin } from '../../server';
import { databaseService, resetLocalStoreForTests } from '../lib/databaseService';
import {
  can,
  canAccessFilialData,
  canAccessTab,
  canDarCienciaDirigente,
  canDevolverPrestacao,
  canHomologarPrestacao,
  getAllowedTabs,
  isSedeTreasuryUser,
  Permission,
  resolveDefaultTab
} from '../lib/permissions';
import { listUsers } from '../mockData';
import { PrestacaoContas, User } from '../types';

const getUser = (id: string): User => {
  const u = listUsers.find(item => item.id === id);
  if (!u) throw new Error(`Seed user ${id} not found`);
  return u;
};

const pastorLocalF01: User = {
  id: 'u_pastor_f01',
  name: 'Pastor Antônio Souza (Cabedelo)',
  email: 'pastor.f01@adbras.org.br',
  role: 'PASTOR',
  filialId: 'FILIAL_01',
  ativo: true
};

const pastorSede: User = {
  id: 'u_pastor_sede',
  name: 'Pastor Presidente Sede',
  email: 'pastor.sede@adbras.org.br',
  role: 'PASTOR',
  filialId: 'SEDE',
  ativo: true
};

let server: http.Server;
let baseUrl: string;

beforeAll(async () => {
  await new Promise<void>(resolve => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  setSupabaseAdmin(null);
  await new Promise<void>((resolve, reject) => {
    server.close(err => (err ? reject(err) : resolve()));
  });
});

function createMockSupabase(
  users: Array<{
    token: string;
    id: string;
    email: string;
    nome: string;
    perfil: string;
    igreja_id: string;
    ativo: boolean;
  }>,
  options?: { failTable?: string }
) {
  const rows = users.map(u => ({
    id: u.id,
    uid: u.id,
    nome: u.nome,
    email: u.email,
    perfil: u.perfil,
    igreja_id: u.igreja_id,
    ativo: u.ativo
  }));

  const ssotStore = {
    usuarios: rows,
    prestacoes_contas: [] as any[],
    receitas: [] as any[],
    auditoria_logs: [] as any[]
  };

  const client = {
    ssotStore,
    auth: {
      getUser: async (jwt: string) => {
        const match = users.find(u => u.token === jwt);
        if (!match) return { data: { user: null }, error: { message: 'Invalid JWT' } };
        return { data: { user: { id: match.id, email: match.email } }, error: null };
      },
      admin: {
        updateUserById: async (uid: string, attrs: any) => {
          if (options?.failTable === 'auth') {
            return { data: null, error: { message: 'Auth SSOT write failed' } };
          }
          return { data: { user: { id: uid, ...attrs } }, error: null };
        }
      }
    },
    from: (table: string) => ({
      select: (_cols?: string) => {
        if (table === 'auditoria_logs') {
          return {
            order: () => Promise.resolve({ data: ssotStore.auditoria_logs, error: null }),
            then: (resolve: any) => resolve({ data: ssotStore.auditoria_logs, error: null })
          };
        }
        if (table !== 'usuarios') {
          return {
            or: () => Promise.resolve({ data: [], error: null }),
            eq: () => Promise.resolve({ data: [], error: null }),
            order: () => Promise.resolve({ data: [], error: null })
          };
        }
        return {
          or: (filterStr: string) => {
            const matched = ssotStore.usuarios.filter(
              r =>
                filterStr.toLowerCase().includes(r.email.toLowerCase()) ||
                filterStr.includes(r.uid) ||
                filterStr.includes(r.id)
            );
            return {
              order: () => Promise.resolve({ data: matched, error: null }),
              then: (resolve: any) => resolve({ data: matched, error: null })
            };
          },
          eq: (_col: string, val: string) => ({
            then: (resolve: any) =>
              resolve({
                data: ssotStore.usuarios.filter(
                  r => r.email.toLowerCase() === val.toLowerCase() || r.id === val || r.uid === val
                ),
                error: null
              })
          }),
          order: () => Promise.resolve({ data: ssotStore.usuarios, error: null }),
          then: (resolve: any) => resolve({ data: ssotStore.usuarios, error: null })
        };
      },
      insert: async (payload: any[]) => {
        if (options?.failTable === table) {
          return { data: null, error: { message: `SSOT insert failure on ${table}` } };
        }
        if (table === 'receitas') ssotStore.receitas.push(...payload);
        if (table === 'auditoria_logs') ssotStore.auditoria_logs.push(...payload);
        return { data: payload, error: null };
      },
      upsert: async (payload: any[]) => {
        if (options?.failTable === table) {
          return { data: null, error: { message: `SSOT upsert failure on ${table}` } };
        }
        if (table === 'prestacoes_contas') ssotStore.prestacoes_contas.push(...payload);
        return { data: payload, error: null };
      },
      update: (patch: any) => ({
        eq: (col: string, val: string) => {
          const updated: any[] = [];
          if (options?.failTable === table) {
            return {
              select: async () => ({ data: null, error: { message: `SSOT update failure on ${table}` } }),
              then: (resolve: any) => resolve({ data: null, error: { message: `SSOT update failure on ${table}` } })
            };
          }
          if (table === 'usuarios') {
            for (const row of ssotStore.usuarios) {
              if ((row as any)[col] === val || row.uid === val || row.id === val) {
                Object.assign(row, patch);
                updated.push(row);
              }
            }
          }
          return {
            select: async () => ({ data: updated, error: null }),
            then: (resolve: any) => resolve({ data: updated, error: null })
          };
        }
      })
    })
  };

  return client;
}

describe('CORREÇÃO DE REGRESSÃO — RBAC, Abas por Perfil e Alçada Backend/Frontend', () => {
  beforeEach(() => {
    resetLocalStoreForTests();
  });

  it('1. Tesoureiro e 2º Tesoureiro da Congregação (FILIAL): exatamente tesouraria-facil, prestacoes e relatorios da própria filial, sem receitas e com idêntico nível operacional local', async () => {
    const f10Tes1 = getUser('u_aline_f10');
    const f10Tes2 = getUser('u_f10_tes2');

    // Abas idênticas para titular e substituto local: Tesouraria Fácil, Prestação de Contas e Relatórios
    expect(getAllowedTabs(f10Tes1)).toEqual(['tesouraria-facil', 'prestacoes', 'relatorios']);
    expect(getAllowedTabs(f10Tes2)).toEqual(['tesouraria-facil', 'prestacoes', 'relatorios']);
    expect(resolveDefaultTab(f10Tes1)).toBe('tesouraria-facil');
    expect(resolveDefaultTab(f10Tes2)).toBe('tesouraria-facil');

    const abasBloqueadas = [
      'receitas',
      'despesas',
      'caixas',
      'dizimistas',
      'patrimonio',
      'dashboard',
      'conciliacao',
      'fluxo-projetado',
      'orcamento',
      'projecao-ia',
      'contas-pagar',
      'usuarios',
      'auditoria',
      'configuracoes',
      'supabase',
      'pwa',
      'aba-desconhecida'
    ];
    for (const tab of abasBloqueadas) {
      expect(canAccessTab(f10Tes1, tab)).toBe(false);
      expect(canAccessTab(f10Tes2, tab)).toBe(false);
    }

    // Mesmas permissões operacionais locais e bloqueio total de receitas / geração de culto / homologação / devolução
    for (const user of [f10Tes1, f10Tes2]) {
      expect(can(user, Permission.LANCAR_DESPESA)).toBe(true);
      expect(can(user, Permission.RETIFICAR_DESPESA)).toBe(true);
      expect(can(user, Permission.TRANSFERIR_CUSTODIA)).toBe(true);
      expect(can(user, Permission.GERIR_CONTAS_PAGAR)).toBe(true);
      expect(can(user, Permission.APURAR_CULTO_CONFERIR)).toBe(true);
      expect(can(user, Permission.GERIR_PATRIMONIO)).toBe(true);
      expect(can(user, Permission.SUBMETER_PRESTACAO)).toBe(true);

      expect(can(user, Permission.LANCAR_RECEITA)).toBe(false);
      expect(can(user, Permission.RETIFICAR_RECEITA)).toBe(false);
      expect(can(user, Permission.APURAR_CULTO_GERAR)).toBe(false);
      expect(can(user, Permission.HOMOLOGAR_PRESTACAO_SEDE)).toBe(false);
      expect(can(user, Permission.DEVOLVER_PRESTACAO_CORRECAO)).toBe(false);
      expect(can(user, Permission.SETTINGS_USERS)).toBe(false);

      await expect(
        databaseService.addReceita(
          {
            data: '2026-11-11',
            filialId: 'FILIAL_10',
            categoria: 'Dízimos',
            valor: 100,
            formaPagamento: 'PIX',
            meioFinanceiro: 'CONTA_BANCARIA',
            descricao: 'Tentativa indevida congregação'
          },
          user
        )
      ).rejects.toThrow(/Acesso negado/i);

      await expect(
        databaseService.addSessaoCulto(
          {
            filialId: 'FILIAL_10',
            data: '2026-11-11',
            culto: 'Culto Domingo',
            proposito: 'GERAR',
            valorFisico: 100,
            valorBanco: 50,
            chaveUnica: 'FILIAL_10::2026-11-11::Culto Domingo',
            criadoPor: user.name
          },
          user
        )
      ).rejects.toThrow(/Acesso negado/i);
    }
  });

  it('2. Dirigente Local: inspeção na própria unidade, dá ciência obrigatória, devolve prestação com motivo obrigatório e possui ZERO operações financeiras/patrimônio', async () => {
    const dirLocal = getUser('u_olhos_f10');

    expect(getAllowedTabs(dirLocal)).toEqual(['tesouraria-facil', 'prestacoes', 'relatorios']);
    expect(canAccessTab(dirLocal, 'dashboard')).toBe(false);
    expect(canAccessTab(dirLocal, 'receitas')).toBe(false);
    expect(canAccessTab(dirLocal, 'despesas')).toBe(false);
    expect(canAccessTab(dirLocal, 'patrimonio')).toBe(false);
    expect(canAccessTab(dirLocal, 'usuarios')).toBe(false);

    // Zero operações financeiras e zero patrimônio
    expect(can(dirLocal, Permission.LANCAR_RECEITA)).toBe(false);
    expect(can(dirLocal, Permission.RETIFICAR_RECEITA)).toBe(false);
    expect(can(dirLocal, Permission.LANCAR_DESPESA)).toBe(false);
    expect(can(dirLocal, Permission.RETIFICAR_DESPESA)).toBe(false);
    expect(can(dirLocal, Permission.TRANSFERIR_CUSTODIA)).toBe(false);
    expect(can(dirLocal, Permission.GERIR_CONTAS_PAGAR)).toBe(false);
    expect(can(dirLocal, Permission.APURAR_CULTO_GERAR)).toBe(false);
    expect(can(dirLocal, Permission.APURAR_CULTO_CONFERIR)).toBe(false);
    expect(can(dirLocal, Permission.GERIR_PATRIMONIO)).toBe(false);
    expect(can(dirLocal, Permission.SUBMETER_PRESTACAO)).toBe(false);
    expect(can(dirLocal, Permission.HOMOLOGAR_PRESTACAO_SEDE)).toBe(false);
    expect(can(dirLocal, Permission.DAR_CIENCIA_DIRIGENTE)).toBe(true);
    expect(can(dirLocal, Permission.DEVOLVER_PRESTACAO_CORRECAO)).toBe(true);

    await expect(
      databaseService.addReceita(
        {
          data: '2026-11-11',
          filialId: 'FILIAL_10',
          categoria: 'Ofertas',
          valor: 50,
          formaPagamento: 'Dinheiro',
          meioFinanceiro: 'CAIXA_FISICO',
          descricao: 'Dirigente tentando lançar receita'
        },
        dirLocal
      )
    ).rejects.toThrow(/Acesso negado/i);

    await expect(
      databaseService.addDespesa(
        {
          data: '2026-11-11',
          filialId: 'FILIAL_10',
          categoria: 'Manutenção',
          fornecedor: 'Loja',
          descricao: 'Dirigente tentando lançar despesa',
          valor: 40,
          formaPagamento: 'Dinheiro',
          meioFinanceiro: 'CAIXA_FISICO'
        },
        dirLocal
      )
    ).rejects.toThrow(/Acesso negado/i);

    await expect(
      databaseService.addPatrimonio(
        {
          nome: 'Microfone',
          categoria: 'Equipamentos',
          filialId: 'FILIAL_10',
          valorEstimado: 300,
          estadoConservacao: 'Bom'
        },
        undefined,
        dirLocal
      )
    ).rejects.toThrow(/patrimonial/i);

    // Dirigente Local pode dar ciência e pode devolver prestação da própria filial não homologada e não autossubmetida
    const prestPendente = (await databaseService.getPrestacoes(dirLocal)).find(
      p => p.id === 'pr-novarepublica-2026-09'
    ) as PrestacaoContas;
    expect(canDarCienciaDirigente(dirLocal, prestPendente).allowed).toBe(true);
    expect(canDevolverPrestacao(dirLocal, prestPendente).allowed).toBe(true);

    // Sem motivo obrigatório -> rejeita
    await expect(
      databaseService.devolverPrestacaoSede(prestPendente.id, dirLocal, '   ')
    ).rejects.toThrow(/motivo/i);

    // Com motivo válido -> devolve com auditoria
    const devolvida = await databaseService.devolverPrestacaoSede(
      prestPendente.id,
      dirLocal,
      'Faltou anexo da fatura de energia elétrica.'
    );
    expect(devolvida.status).toBe('Rejeitado');
    expect(devolvida.motivoRejeicao).toContain('Faltou anexo');

    // Bloqueia devolução de prestação já homologada (2026-10)
    const prestHomologada = (await databaseService.getPrestacoes(dirLocal)).find(
      p => p.id === 'pr-novarepublica-2026-10'
    ) as PrestacaoContas;
    expect(canDevolverPrestacao(dirLocal, prestHomologada).allowed).toBe(false);
    await expect(
      databaseService.devolverPrestacaoSede(prestHomologada.id, dirLocal, 'Tentativa em selada')
    ).rejects.toThrow(/homologada/i);

    // Bloqueia devolução de outra filial
    const prestOutraFilial: PrestacaoContas = {
      id: 'pr-f01-2026-11',
      filialId: 'FILIAL_01',
      mesReferencia: '2026-11',
      status: 'Em análise',
      versao: 1,
      vistoDirigenteLocal: false,
      enviadoPor: 'Tesoureiro F01'
    };
    expect(canDevolverPrestacao(dirLocal, prestOutraFilial).allowed).toBe(false);
  });

  it('3. Tesoureiro e 2º Tesoureiro da Sede: alçada plena da Tesouraria da Sede com segregação preservada', () => {
    const sedeTes1 = getUser('u_sede_tes');
    const sedeTes2 = getUser('u_sede_tes2');

    for (const user of [sedeTes1, sedeTes2]) {
      expect(isSedeTreasuryUser(user)).toBe(true);
      expect(can(user, Permission.LANCAR_RECEITA)).toBe(true);
      expect(can(user, Permission.RETIFICAR_RECEITA)).toBe(true);
      expect(can(user, Permission.LANCAR_DESPESA)).toBe(true);
      expect(can(user, Permission.APURAR_CULTO_GERAR)).toBe(true);
      expect(can(user, Permission.APURAR_CULTO_CONFERIR)).toBe(true);
      expect(can(user, Permission.HOMOLOGAR_PRESTACAO_SEDE)).toBe(true);
      expect(can(user, Permission.DEVOLVER_PRESTACAO_CORRECAO)).toBe(true);
      expect(canAccessTab(user, 'prestacoes')).toBe(true);
      expect(canAccessTab(user, 'relatorios')).toBe(true);
      expect(canAccessTab(user, 'receitas')).toBe(true);
      expect(canAccessTab(user, 'usuarios')).toBe(false);
      expect(canAccessTab(user, 'auditoria')).toBe(false);
    }

    // Auto-homologação continua bloqueada por segregação
    const prAuto: PrestacaoContas = {
      id: 'pr-seg-1',
      filialId: 'FILIAL_10',
      mesReferencia: '2026-11',
      status: 'Em análise',
      versao: 1,
      vistoDirigenteLocal: true,
      enviadoPorUid: sedeTes2.id,
      enviadoPor: sedeTes2.name
    };
    expect(canHomologarPrestacao(sedeTes2, prAuto).allowed).toBe(false);
  });

  it('4. ADMIN e PASTOR: zero homologação, zero movimentação financeira, Pastor local estritamente escopado à própria filial', async () => {
    const admin = getUser('u_nelson');

    expect(can(admin, Permission.HOMOLOGAR_PRESTACAO_SEDE)).toBe(false);
    expect(can(admin, Permission.LANCAR_RECEITA)).toBe(false);
    expect(can(admin, Permission.LANCAR_DESPESA)).toBe(false);
    expect(can(admin, Permission.GERIR_PATRIMONIO)).toBe(false);
    expect(canAccessTab(admin, 'usuarios')).toBe(true);
    expect(canAccessTab(admin, 'configuracoes')).toBe(true);
    expect(canAccessTab(admin, 'supabase')).toBe(true);
    expect(canAccessTab(admin, 'auditoria')).toBe(true);

    expect(can(pastorSede, Permission.HOMOLOGAR_PRESTACAO_SEDE)).toBe(false);
    expect(can(pastorSede, Permission.LANCAR_RECEITA)).toBe(false);
    expect(can(pastorSede, Permission.LANCAR_DESPESA)).toBe(false);
    expect(canAccessTab(pastorSede, 'dashboard')).toBe(true);
    expect(canAccessTab(pastorSede, 'auditoria')).toBe(true);
    expect(canAccessTab(pastorSede, 'usuarios')).toBe(true);

    // Pastor local (FILIAL_01) sem dashboard/auditoria global e escopado à FILIAL_01
    expect(getAllowedTabs(pastorLocalF01)).toEqual([
      'tesouraria-facil',
      'prestacoes',
      'relatorios',
      'usuarios'
    ]);
    expect(canAccessTab(pastorLocalF01, 'dashboard')).toBe(false);
    expect(canAccessTab(pastorLocalF01, 'auditoria')).toBe(false);
    expect(canAccessFilialData(pastorLocalF01, 'FILIAL_01')).toBe(true);
    expect(canAccessFilialData(pastorLocalF01, 'FILIAL_10')).toBe(false);
    expect(canAccessFilialData(pastorLocalF01, 'SEDE')).toBe(false);

    // databaseService.getUsers retorna apenas usuários da FILIAL_01 para pastorLocalF01
    const usersVisibleF01 = await databaseService.getUsers(pastorLocalF01);
    expect(usersVisibleF01.every(u => u.filialId === 'FILIAL_01')).toBe(true);
  });

  it('5. Isolamento cross-filial em databaseService: usuário local não lê nem altera registros de outra congregação', async () => {
    const f10Tes1 = getUser('u_aline_f10');
    const receitasF10 = await databaseService.getReceitas(f10Tes1);
    const despesasF10 = await databaseService.getDespesas(f10Tes1);
    const prestacoesF10 = await databaseService.getPrestacoes(f10Tes1);
    const patrimoniosF10 = await databaseService.getPatrimonios(f10Tes1);

    expect(receitasF10.every(r => r.filialId === 'FILIAL_10')).toBe(true);
    expect(despesasF10.every(d => d.filialId === 'FILIAL_10')).toBe(true);
    expect(prestacoesF10.every(p => p.filialId === 'FILIAL_10')).toBe(true);
    expect(patrimoniosF10.every(p => p.filialId === 'FILIAL_10')).toBe(true);

    await expect(
      databaseService.addDespesa(
        {
          data: '2026-11-11',
          filialId: 'FILIAL_01',
          categoria: 'Manutenção',
          fornecedor: 'Loja Externa',
          descricao: 'Tentativa cross-filial',
          valor: 20,
          formaPagamento: 'Dinheiro',
          meioFinanceiro: 'CAIXA_FISICO'
        },
        f10Tes1
      )
    ).rejects.toThrow(/própria congregação/i);
  });

  it('6. Backend Express valida /api/lancamentos/receita, /api/prestacoes/devolver e escopo de /api/users/list', async () => {
    const mockClient = createMockSupabase([
      {
        token: 'tok-sede-tes1',
        id: 'u_sede_tes',
        email: 'adbrasparaibatesourariasede@gmail.com',
        nome: 'Tesouraria Sede AD Brás PB',
        perfil: 'TESOUREIRO',
        igreja_id: 'SEDE',
        ativo: true
      },
      {
        token: 'tok-f10-tes1',
        id: 'u_aline_f10',
        email: 'alineroberta1975@gmail.com',
        nome: 'Aline Roberta - Tesoureira Nova República',
        perfil: 'TESOUREIRO',
        igreja_id: 'FILIAL_10',
        ativo: true
      },
      {
        token: 'tok-f10-dir',
        id: 'u_olhos_f10',
        email: 'olhosdelincese@gmail.com',
        nome: 'Dirigente Local - Nova República',
        perfil: 'DIRIGENTE_LOCAL',
        igreja_id: 'FILIAL_10',
        ativo: true
      },
      {
        token: 'tok-f01-pastor',
        id: 'u_pastor_f01',
        email: 'pastor.f01@adbras.org.br',
        nome: 'Pastor Antônio Souza (Cabedelo)',
        perfil: 'PASTOR',
        igreja_id: 'FILIAL_01',
        ativo: true
      }
    ]);
    setSupabaseAdmin(mockClient as any);

    // /api/lancamentos/receita: Tesoureira de congregação recebe 403, Sede recebe 200 e grava no SSOT
    const recPayload = {
      receita: {
        filialId: 'FILIAL_10',
        data: '2026-11-11',
        valor: 200,
        categoria: 'Dízimos'
      }
    };

    const unauthRec = await fetch(`${baseUrl}/api/lancamentos/receita`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(recPayload)
    });
    expect(unauthRec.status).toBe(401);

    const branchRec = await fetch(`${baseUrl}/api/lancamentos/receita`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer tok-f10-tes1'
      },
      body: JSON.stringify(recPayload)
    });
    expect(branchRec.status).toBe(403);

    const dirRec = await fetch(`${baseUrl}/api/lancamentos/receita`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer tok-f10-dir'
      },
      body: JSON.stringify(recPayload)
    });
    expect(dirRec.status).toBe(403);

    const sedeRec = await fetch(`${baseUrl}/api/lancamentos/receita`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer tok-sede-tes1'
      },
      body: JSON.stringify(recPayload)
    });
    expect(sedeRec.status).toBe(200);
    const sedeRecBody = await sedeRec.json();
    expect(sedeRecBody.ssotPersisted).toBe(true);
    expect(mockClient.ssotStore.receitas.length).toBe(1);

    // /api/prestacoes/devolver: Dirigente Local devolve própria filial com motivo (200); sem motivo (400); homologada (409); outra filial (403)
    const prF10Pendente = {
      id: 'pr-novarepublica-2026-09',
      filialId: 'FILIAL_10',
      mesReferencia: '2026-09',
      status: 'Em análise',
      enviadoPorUid: 'u_aline_f10',
      enviadoPor: 'Aline Roberta'
    };

    const devSemMotivo = await fetch(`${baseUrl}/api/prestacoes/devolver`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer tok-f10-dir'
      },
      body: JSON.stringify({ prestacao: prF10Pendente, motivo: '' })
    });
    expect(devSemMotivo.status).toBe(400);

    const devTesLocal = await fetch(`${baseUrl}/api/prestacoes/devolver`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer tok-f10-tes1'
      },
      body: JSON.stringify({ prestacao: prF10Pendente, motivo: 'Tentativa indevida' })
    });
    expect(devTesLocal.status).toBe(403);

    const devOutraFilial = await fetch(`${baseUrl}/api/prestacoes/devolver`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer tok-f10-dir'
      },
      body: JSON.stringify({
        prestacao: { ...prF10Pendente, filialId: 'FILIAL_01' },
        motivo: 'Tentativa cross-filial'
      })
    });
    expect(devOutraFilial.status).toBe(403);

    const devHomologada = await fetch(`${baseUrl}/api/prestacoes/devolver`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer tok-f10-dir'
      },
      body: JSON.stringify({
        prestacao: { ...prF10Pendente, status: 'Homologada' },
        motivo: 'Tentativa em selada'
      })
    });
    expect(devHomologada.status).toBe(409);

    const devOk = await fetch(`${baseUrl}/api/prestacoes/devolver`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer tok-f10-dir'
      },
      body: JSON.stringify({
        prestacao: prF10Pendente,
        motivo: 'Anexar recibo faltante'
      })
    });
    expect(devOk.status).toBe(200);
    const devOkBody = await devOk.json();
    expect(devOkBody.ssotPersisted).toBe(true);
    expect(mockClient.ssotStore.prestacoes_contas.length).toBe(1);

    // /api/users/list: Pastor local recebe apenas usuários da própria filial (FILIAL_01)
    const usersRes = await fetch(`${baseUrl}/api/users/list`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer tok-f01-pastor'
      },
      body: JSON.stringify({})
    });
    expect(usersRes.status).toBe(200);
    const usersJson = await usersRes.json();
    expect(Array.isArray(usersJson.users)).toBe(true);
    expect(usersJson.users.length).toBe(1);
    expect(usersJson.users[0].filialId).toBe('FILIAL_01');
  });

  it('7. Tesoureiro e 2º Tesoureiro local acessam Prestação de Contas e Relatórios da própria unidade, preparam/submetem e são bloqueados em outra filial e homologação', async () => {
    const f10Tes1 = getUser('u_aline_f10');
    const f10Tes2 = getUser('u_f10_tes2');
    const f10Dir = getUser('u_olhos_f10');
    const sedeTes1 = getUser('u_sede_tes');

    // 1 e 4: Tesoureiro e 2º Tesoureiro locais acessam prestacoes e relatorios próprios
    for (const opLocal of [f10Tes1, f10Tes2]) {
      expect(canAccessTab(opLocal, 'prestacoes')).toBe(true);
      expect(canAccessTab(opLocal, 'relatorios')).toBe(true);
      expect(canAccessFilialData(opLocal, 'FILIAL_10')).toBe(true);

      // 5: Não acessam dados/relatórios de outras filiais ou visão global ('all' / 'SEDE')
      expect(canAccessFilialData(opLocal, 'FILIAL_01')).toBe(false);
      expect(canAccessFilialData(opLocal, 'FILIAL_02')).toBe(false);
      expect(canAccessFilialData(opLocal, 'SEDE')).toBe(false);
      expect(canAccessFilialData(opLocal, 'all')).toBe(false);

      const prestacoesF10 = await databaseService.getPrestacoes(opLocal);
      expect(prestacoesF10.every(p => p.filialId === 'FILIAL_10')).toBe(true);
      const receitasF10 = await databaseService.getReceitas(opLocal);
      expect(receitasF10.every(r => r.filialId === 'FILIAL_10')).toBe(true);
      const despesasF10 = await databaseService.getDespesas(opLocal);
      expect(despesasF10.every(d => d.filialId === 'FILIAL_10')).toBe(true);
    }

    // 2 e 6: Tesoureiro local e 2º Tesoureiro local preparam e submetem prestação da própria unidade (inclusive após devolução)
    const { prestacao: prSubmetida } = await databaseService.submeterPrestacaoComFechamento({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-11',
      enviadoPor: f10Tes2.name,
      submitterUser: f10Tes2,
      observacoes: 'Submissão local pelo 2º Tesoureiro'
    });
    expect(prSubmetida.filialId).toBe('FILIAL_10');
    expect(prSubmetida.status).toBe('Em análise');

    // Tentativa de submeter prestação para outra filial é rejeitada
    await expect(
      databaseService.submeterPrestacaoComFechamento({
        filialId: 'FILIAL_02',
        mesReferencia: '2026-11',
        enviadoPor: f10Tes1.name,
        submitterUser: f10Tes1
      })
    ).rejects.toThrow(/própria congregação|Acesso negado/i);

    // 3: Dirigente local dá ciência, mas Tesoureiro local e 2º Tesoureiro local NÃO conseguem homologar
    await databaseService.darCienciaDirigente(prSubmetida.id, f10Dir);

    await expect(
      databaseService.homologarPrestacaoSede(prSubmetida.id, f10Tes1)
    ).rejects.toThrow(/Tesouraria da Sede/i);
    await expect(
      databaseService.homologarPrestacaoSede(prSubmetida.id, f10Tes2)
    ).rejects.toThrow(/Tesouraria da Sede/i);

    // 9: Acesso direto a rotas administrativas/homologação/receitas não contorna restrições
    const directClient = createMockSupabase([
      {
        token: 'tok-f10-tes1',
        id: 'u_aline_f10',
        email: 'alineroberta1975@gmail.com',
        nome: 'Aline Roberta',
        perfil: 'TESOUREIRO',
        igreja_id: 'FILIAL_10',
        ativo: true
      },
      {
        token: 'tok-f10-tes2',
        id: 'u_f10_tes2',
        email: 'tesoureiro2.f10@adbras.org.br',
        nome: '2º Tesoureiro F10',
        perfil: 'SEGUNDO_TESOUREIRO',
        igreja_id: 'FILIAL_10',
        ativo: true
      }
    ]);
    setSupabaseAdmin(directClient as any);

    for (const tok of ['tok-f10-tes1', 'tok-f10-tes2']) {
      const rHom = await fetch(`${baseUrl}/api/prestacoes/homologar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
        body: JSON.stringify({ prestacao: { ...prSubmetida, vistoDirigenteLocal: true } })
      });
      expect(rHom.status).toBe(403);

      const rRec = await fetch(`${baseUrl}/api/lancamentos/receita`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
        body: JSON.stringify({ receita: { filialId: 'FILIAL_10', data: '2026-11-12', valor: 150 } })
      });
      expect(rRec.status).toBe(403);

      const rUsers = await fetch(`${baseUrl}/api/users/toggle-active`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
        body: JSON.stringify({ targetUserId: 'u_f10_tes2', action: 'deactivate' })
      });
      expect(rUsers.status).toBe(403);

      const rAudit = await fetch(`${baseUrl}/api/auditoria/list`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
        body: JSON.stringify({})
      });
      expect(rAudit.status).toBe(403);
    }

    // Apenas Tesouraria da Sede autorizada (que não submeteu nem deu ciência) homologa
    const homologada = await databaseService.homologarPrestacaoSede(prSubmetida.id, sedeTes1);
    expect(homologada?.status).toBe('Aprovado');
  });

  it('8. Auditoria de Contingência Backend (fail-closed): sem SUPABASE_SERVICE_ROLE_KEY, rotas administrativas e financeiras retornam 503 sem falso sucesso', async () => {
    setSupabaseAdmin(null);

    // Health identifica explicitamente modo de contingência
    const healthRes = await fetch(`${baseUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    const healthJson = await healthRes.json();
    expect(healthJson.contingencyMode).toBe(true);
    expect(healthJson.ssotConfigured).toBe(false);
    expect(healthJson.supabase).toBe('contingency_fail_closed');

    // Rotas autenticadas administrativas/financeiras em contingência DEVEM bloquear fail-closed (503) sem persistência local simulada
    const endpointsProtegidos = [
      { path: '/api/users/list', body: {} },
      { path: '/api/users/toggle-active', body: { targetUserId: 'u_f10_tes2', action: 'deactivate' } },
      { path: '/api/invitations/create', body: { inviteeEmail: 'a@b.com', role: 'TESOUREIRO', filialId: 'FILIAL_10' } },
      { path: '/api/auditoria/add', body: { action: 'Teste contingencia' } },
      { path: '/api/auditoria/list', body: {} },
      { path: '/api/auth/change-password', body: { newPassword: 'NovaSenha2026' } },
      { path: '/api/prestacoes/homologar', body: { prestacao: { id: 'p1', filialId: 'FILIAL_10', mesReferencia: '2026-11', vistoDirigenteLocal: true } } },
      { path: '/api/prestacoes/devolver', body: { prestacao: { id: 'p1', filialId: 'FILIAL_10', mesReferencia: '2026-11' }, motivo: 'Teste' } },
      { path: '/api/lancamentos/receita', body: { receita: { filialId: 'SEDE', data: '2026-11-12', valor: 100 } } }
    ];

    for (const ep of endpointsProtegidos) {
      const res = await fetch(`${baseUrl}${ep.path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer qualquer-token'
        },
        body: JSON.stringify(ep.body)
      });
      expect(res.status).toBe(503);
      const body = await res.json();
      expect(body.contingencyMode).toBe(true);
      expect(body.ssotPersisted).toBe(false);
    }

    // Sem persistência real no SSOT (falha de gravação na tabela SSOT), não pode responder sucesso
    const failingMock = createMockSupabase(
      [
        {
          token: 'tok-admin',
          id: 'u_nelson',
          email: 'nelson.aline@gmail.com',
          nome: 'Nelson Admin',
          perfil: 'ADMIN',
          igreja_id: 'SEDE',
          ativo: true
        },
        {
          token: 'tok-sede-tes1',
          id: 'u_sede_tes',
          email: 'adbrasparaibatesourariasede@gmail.com',
          nome: 'Tesouraria Sede',
          perfil: 'TESOUREIRO',
          igreja_id: 'SEDE',
          ativo: true
        }
      ],
      { failTable: 'usuarios' }
    );
    setSupabaseAdmin(failingMock as any);

    const toggleFailRes = await fetch(`${baseUrl}/api/users/toggle-active`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer tok-admin'
      },
      body: JSON.stringify({ targetUserId: 'u_sede_tes', action: 'deactivate' })
    });
    expect(toggleFailRes.status).toBe(500);
    const toggleFailBody = await toggleFailRes.json();
    expect(toggleFailBody.ssotPersisted).toBe(false);
  });
});
