import { describe, it, expect, beforeEach, beforeAll, afterAll } from 'vitest';
import http from 'http';
import app, { setSupabaseAdmin } from '../../server';
import { databaseService, resetLocalStoreForTests } from '../lib/databaseService';
import { can, canAccessTab, Permission, isSedeTreasuryUser } from '../lib/permissions';
import { listUsers } from '../mockData';
import { User } from '../types';

const getUser = (id: string): User => {
  const u = listUsers.find(item => item.id === id);
  if (!u) throw new Error(`Seed user ${id} not found`);
  return u;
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

function createMockSupabaseForAuth(users: Array<{
  token: string;
  id: string;
  email: string;
  nome: string;
  perfil: string;
  igreja_id: string;
  ativo: boolean;
}>) {
  const rows = users.map(u => ({
    id: u.id,
    uid: u.id,
    nome: u.nome,
    email: u.email,
    perfil: u.perfil,
    igreja_id: u.igreja_id,
    ativo: u.ativo
  }));

  const prestacoesStore: any[] = [];

  return {
    auth: {
      getUser: async (jwt: string) => {
        const match = users.find(u => u.token === jwt);
        if (!match) return { data: { user: null }, error: { message: 'Invalid JWT' } };
        return { data: { user: { id: match.id, email: match.email } }, error: null };
      }
    },
    from: (table: string) => ({
      select: (_cols?: string) => {
        if (table !== 'usuarios') {
          return {
            or: () => Promise.resolve({ data: [], error: null }),
            eq: () => Promise.resolve({ data: [], error: null }),
            order: () => Promise.resolve({ data: [], error: null })
          };
        }
        return {
          or: (filterStr: string) => {
            const matched = rows.filter(r => {
              return filterStr.toLowerCase().includes(r.email.toLowerCase()) || filterStr.includes(r.uid);
            });
            return {
              order: () => Promise.resolve({ data: matched, error: null }),
              then: (resolve: any) => resolve({ data: matched, error: null })
            };
          },
          eq: (col: string, val: string) => ({
            then: (resolve: any) =>
              resolve({
                data: rows.filter(r => {
                  if (col === 'uid') return r.uid === val;
                  if (col === 'id') return r.id === val;
                  return r.email.toLowerCase() === val.toLowerCase();
                }),
                error: null
              })
          }),
          order: () => Promise.resolve({ data: rows, error: null }),
          then: (resolve: any) => resolve({ data: rows, error: null })
        };
      },
      upsert: async (payload: any[]) => {
        if (table === 'prestacoes_contas') {
          prestacoesStore.push(...payload);
        }
        return { data: payload, error: null };
      },
      update: (patch: any) => ({
        eq: async (_col: string, _val: string) => ({ data: [patch], error: null })
      })
    })
  };
}

describe('LOTE 3 — Governança, Autenticação Real, RBAC Granular e Persistência', () => {
  beforeEach(() => {
    resetLocalStoreForTests();
  });

  it('1. Autenticação local verifica senha real, bloqueia senha incorreta/inexistente e nunca aceita perfil inativo', async () => {
    await expect(
      databaseService.authenticateLocalUser('nelson.aline@gmail.com', 'senha_errada')
    ).rejects.toThrow(/Credenciais inválidas/i);

    await expect(
      databaseService.authenticateLocalUser('naoexiste@adbras.org.br', 'AdBras@2026')
    ).rejects.toThrow(/Credenciais inválidas/i);

    await databaseService.setTestCredential('tesouraria2.sede@adbras.org.br', 'AdBras@2026');
    const authenticated = await databaseService.authenticateLocalUser('tesouraria2.sede@adbras.org.br', 'AdBras@2026');
    expect(authenticated.role).toBe('SEGUNDO_TESOUREIRO');
    expect(authenticated.filialId).toBe('SEDE');

    // Desativar conta via ADMIN deve bloquear imediatamente o login
    const admin = getUser('u_nelson');
    await databaseService.toggleUserActive('u_sede_tes2', false, admin);

    await expect(
      databaseService.authenticateLocalUser('tesouraria2.sede@adbras.org.br', 'AdBras@2026')
    ).rejects.toThrow(/INATIVA/i);
  });

  it('2. Elimina fallback privilegiado em getUsuarioByAuthUid (fail-closed retornando null para UID desconhecido ou inativo)', async () => {
    expect(await databaseService.getUsuarioByAuthUid('')).toBeNull();
    expect(await databaseService.getUsuarioByAuthUid('uid-forjado-atacante')).toBeNull();

    const admin = getUser('u_nelson');
    const valido = await databaseService.getUsuarioByAuthUid(admin.id);
    expect(valido?.id).toBe(admin.id);

    await databaseService.toggleUserActive('u_f10_tes2', false, admin);
    expect(await databaseService.getUsuarioByAuthUid('u_f10_tes2')).toBeNull();
  });

  it('3. Matriz RBAC granular contempla SEGUNDO_TESOUREIRO e aplica restrição estrita de tabs e permissões', () => {
    const sedeTes2 = getUser('u_sede_tes2');
    const f10Tes2 = getUser('u_f10_tes2');
    const dirLocal = getUser('u_olhos_f10');
    const pastor: User = {
      id: 'u_pastor_sede',
      name: 'Pastor Presidente Sede',
      email: 'pastor.sede@adbras.org.br',
      role: 'PASTOR',
      filialId: 'SEDE',
      ativo: true
    };
    const admin = getUser('u_nelson');

    expect(isSedeTreasuryUser(sedeTes2)).toBe(true);
    expect(isSedeTreasuryUser(f10Tes2)).toBe(false);
    expect(can(sedeTes2, Permission.HOMOLOGAR_PRESTACAO_SEDE)).toBe(true);
    expect(can(f10Tes2, Permission.HOMOLOGAR_PRESTACAO_SEDE)).toBe(false);
    expect(can(f10Tes2, Permission.LANCAR_DESPESA)).toBe(true);
    expect(can(f10Tes2, Permission.LANCAR_RECEITA)).toBe(false);
    expect(can(f10Tes2, Permission.SUBMETER_PRESTACAO)).toBe(true);

    // Dirigente Local só pode dar ciência e conferir contabilidade, nunca lançar nem homologar
    expect(can(dirLocal, Permission.DAR_CIENCIA_DIRIGENTE)).toBe(true);
    expect(can(dirLocal, Permission.LANCAR_DESPESA)).toBe(false);
    expect(can(dirLocal, Permission.LANCAR_RECEITA)).toBe(false);
    expect(can(dirLocal, Permission.HOMOLOGAR_PRESTACAO_SEDE)).toBe(false);
    expect(canAccessTab(dirLocal, 'prestacoes')).toBe(true);
    expect(canAccessTab(dirLocal, 'relatorios')).toBe(true);
    expect(canAccessTab(dirLocal, 'usuarios')).toBe(false);
    expect(canAccessTab(dirLocal, 'dashboard')).toBe(false);

    // ADMIN / PASTOR não têm permissão de homologar prestação (segregação de funções com Tesouraria Sede)
    expect(can(admin, Permission.HOMOLOGAR_PRESTACAO_SEDE)).toBe(false);
    expect(can(pastor, Permission.HOMOLOGAR_PRESTACAO_SEDE)).toBe(false);
    expect(canAccessTab(admin, 'usuarios')).toBe(true);
    expect(canAccessTab(pastor, 'usuarios')).toBe(true);
  });

  it('4. Fluxo completo persistente de Convites + Cadastro Pendente + Homologação + Troca de Senha', async () => {
    const admin = getUser('u_nelson');
    const pastorLocal: User = {
      id: 'u_pastor_f10',
      name: 'Pastor Local F10',
      email: 'pastor.f10@adbras.org.br',
      role: 'PASTOR',
      filialId: 'FILIAL_10',
      ativo: true
    };

    // Pastor local não pode convidar ADMIN nem para outra filial
    await expect(
      databaseService.createInvitation({
        inviteeEmail: 'invasor@adbras.org.br',
        role: 'ADMIN',
        filialId: 'FILIAL_10',
        requester: pastorLocal
      })
    ).rejects.toThrow(/ADMIN/i);

    await expect(
      databaseService.createInvitation({
        inviteeEmail: 'outra@adbras.org.br',
        role: 'TESOUREIRO',
        filialId: 'FILIAL_02',
        requester: pastorLocal
      })
    ).rejects.toThrow(/própria congregação/i);

    // Admin emite convite válido para 2º Tesoureiro na FILIAL_10
    const invite = await databaseService.createInvitation({
      inviteeEmail: 'novo.tes2@adbras.org.br',
      role: 'SEGUNDO_TESOUREIRO',
      filialId: 'FILIAL_10',
      requester: admin
    });
    expect(invite.status).toBe('Pendente');

    const verified = await databaseService.verifyInvitation(invite.token, 'novo.tes2@adbras.org.br');
    expect(verified.role).toBe('SEGUNDO_TESOUREIRO');

    const createdUser = await databaseService.acceptInvitation({
      token: invite.token,
      email: 'novo.tes2@adbras.org.br',
      name: 'Novo 2º Tesoureiro F10',
      password: 'FortePassword2026'
    });
    // Criado como pendente (inativo) até aprovação administrativa
    expect(createdUser.ativo).toBe(false);

    // Bloqueia login enquanto inativo
    await expect(
      databaseService.authenticateLocalUser('novo.tes2@adbras.org.br', 'FortePassword2026')
    ).rejects.toThrow(/INATIVA/i);

    // Admin ativa usuário -> persistido -> login funciona -> troca senha válida
    await databaseService.toggleUserActive(createdUser.id, true, admin);
    const loggedIn = await databaseService.authenticateLocalUser('novo.tes2@adbras.org.br', 'FortePassword2026');
    expect(loggedIn.id).toBe(createdUser.id);
    expect(loggedIn.ativo).toBe(true);

    // Troca de senha rejeita senha atual inválida e atualiza quando válida
    await expect(
      databaseService.changeLocalPassword(createdUser.id, 'Errada123', 'NovaSenha2026')
    ).rejects.toThrow(/atual incorreta/i);

    await databaseService.changeLocalPassword(createdUser.id, 'FortePassword2026', 'NovaSenha2026');
    await expect(
      databaseService.authenticateLocalUser('novo.tes2@adbras.org.br', 'FortePassword2026')
    ).rejects.toThrow(/Credenciais inválidas/i);
    const relogged = await databaseService.authenticateLocalUser('novo.tes2@adbras.org.br', 'NovaSenha2026');
    expect(relogged.id).toBe(createdUser.id);
  });

  it('5. Backend Express valida SEGUNDO_TESOUREIRO e exige Sede + Ciência Dirigente + Segregação em /api/prestacoes/homologar', async () => {
    setSupabaseAdmin(
      createMockSupabaseForAuth([
        {
          token: 'tok-sede-tes2',
          id: 'u_sede_tes2',
          email: 'tesouraria2.sede@adbras.org.br',
          nome: '2º Tesoureiro Sede',
          perfil: 'SEGUNDO_TESOUREIRO',
          igreja_id: 'SEDE',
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
        },
        {
          token: 'tok-pastor',
          id: 'u_pastor_sede',
          email: 'pastor.sede@adbras.org.br',
          nome: 'Pastor Presidente Sede',
          perfil: 'PASTOR',
          igreja_id: 'SEDE',
          ativo: true
        }
      ]) as any
    );

    const prestacaoSemCiencia = {
      id: 'pr_http_1',
      filialId: 'FILIAL_10',
      mesReferencia: '2026-11',
      status: 'Pendente',
      vistoDirigenteLocal: false,
      enviadoPorUid: 'u_f10_tes2',
      enviadoPor: '2º Tesoureiro F10',
      versao: 1
    };

    // Sem autenticação -> 401
    const unauth = await fetch(`${baseUrl}/api/prestacoes/homologar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prestacao: prestacaoSemCiencia })
    });
    expect(unauth.status).toBe(401);

    // Pastor ou Tesoureiro local -> 403
    const pastorRes = await fetch(`${baseUrl}/api/prestacoes/homologar`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer tok-pastor'
      },
      body: JSON.stringify({ prestacao: { ...prestacaoSemCiencia, vistoDirigenteLocal: true } })
    });
    expect(pastorRes.status).toBe(403);

    const localRes = await fetch(`${baseUrl}/api/prestacoes/homologar`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer tok-f10-tes2'
      },
      body: JSON.stringify({ prestacao: { ...prestacaoSemCiencia, vistoDirigenteLocal: true } })
    });
    expect(localRes.status).toBe(403);

    // Tesouraria Sede mas sem ciência do Dirigente -> 400
    const semCienciaRes = await fetch(`${baseUrl}/api/prestacoes/homologar`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer tok-sede-tes2'
      },
      body: JSON.stringify({ prestacao: prestacaoSemCiencia })
    });
    expect(semCienciaRes.status).toBe(400);

    // Auto-homologação (enviadoPorUid === requester.id) -> 403
    const selfRes = await fetch(`${baseUrl}/api/prestacoes/homologar`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer tok-sede-tes2'
      },
      body: JSON.stringify({
        prestacao: {
          ...prestacaoSemCiencia,
          vistoDirigenteLocal: true,
          enviadoPorUid: 'u_sede_tes2'
        }
      })
    });
    expect(selfRes.status).toBe(403);

    // Homologação autorizada pelo 2º Tesoureiro da Sede -> 200 com hash SHA-256 SSOT-...
    const okRes = await fetch(`${baseUrl}/api/prestacoes/homologar`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer tok-sede-tes2'
      },
      body: JSON.stringify({
        prestacao: {
          ...prestacaoSemCiencia,
          vistoDirigenteLocal: true
        }
      })
    });
    expect(okRes.status).toBe(200);
    const okBody = await okRes.json();
    expect(okBody.status).toBe('success');
    expect(okBody.ssotPersisted).toBe(true);
    expect(okBody.contingencyMode).toBe(false);
    expect(okBody.hashIntegridade).toMatch(/^SSOT-[0-9A-F]{16}$/);
    expect(okBody.homologadoPor.role).toBe('SEGUNDO_TESOUREIRO');
  });
});
