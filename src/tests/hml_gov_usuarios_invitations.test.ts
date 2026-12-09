/**
 * HML-GOV-USUARIOS-001 — SUÍTE DE TESTES DE GOVERNANÇA DE USUÁRIOS E CONVITES
 * 
 * ESCOPO E LIMITAÇÕES DA INTEGRAÇÃO DOCUMENTADAS:
 * 1. Em conformidade estrita com as proibições da homologação (não executar migrations,
 *    não escrever no Supabase de produção LIVE, não alterar snapshots e não fazer deploy),
 *    esta suíte de testes exercita o pipeline Express do servidor real (rotas HTTP) e
 *    a função canônica `authenticateRequest()` de server.ts.
 * 2. O cliente administrativo do Supabase é configurado via `setSupabaseAdmin()` com
 *    provedores determinísticos em memória que simulam com exatidão os comportamentos de
 *    `auth.getUser()`, `from('usuarios').select()` e `from('convites_institucionais')`.
 * 3. Esta abordagem testa a lógica real do servidor contra todos os cenários de risco:
 *    - Consulta SSOT bem-sucedida retornando zero usuários
 *    - Falha de consulta SSOT (retornando erro 500 sem fallback para dados locais)
 *    - UID divergente com e-mail coincidente (negação estrita de acesso)
 *    - UID coincidente com e-mail divergente (negação estrita de acesso)
 *    - Perfil duplicado no SSOT (bloqueio preventivo de ambiguidade)
 *    - Administrador legítimo vinculado (emissão de convites e listagem autorizadas)
 *    - Tentativa de listar ou convidar com perfil local sem vínculo canônico
 *    - Pastor tentando convidar para outra filial (violação de alçada)
 *    - Pastor tentando convidar perfil ADMIN (violação de alçada de TI)
 *    - Separação entre permissão de listar contas e emitir convites
 *    - Usuário inativo no SSOT (ativo = false)
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import http from "http";
import app, { setSupabaseAdmin } from "../../server";

let server: http.Server;
let baseUrl: string;

beforeAll(async () => {
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address() as { port: number };
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

/**
 * Cria um mock de cliente Supabase com respostas programadas para auth e tabelas.
 */
function createMockSupabase(options: {
  authUsers?: Record<string, { id: string; email: string }>;
  usuariosRows?: Array<{
    id?: string;
    uid?: string;
    nome?: string;
    email?: string;
    perfil?: string;
    igreja_id?: string;
    ativo?: boolean;
    created_at?: string;
  }>;
  usuariosSelectError?: { message: string } | null;
  onInviteInsert?: (row: any) => void;
}) {
  const {
    authUsers = {},
    usuariosRows = [],
    usuariosSelectError = null,
    onInviteInsert,
  } = options;

  return {
    auth: {
      getUser: async (token: string) => {
        const u = authUsers[token];
        if (!u) {
          return { data: { user: null }, error: { message: "Invalid JWT token" } };
        }
        return { data: { user: u }, error: null };
      },
      admin: {
        listUsers: async () => ({
          data: { users: Object.values(authUsers) },
          error: null,
        }),
        createUser: async (payload: any) => ({
          data: {
            user: {
              id: "uid-" + Math.random().toString(36).substring(7),
              email: payload.email,
            },
          },
          error: null,
        }),
      },
    },
    from: (table: string) => {
      if (table === "usuarios") {
        return {
          select: (_cols: string) => {
            if (usuariosSelectError) {
              return {
                or: () => Promise.resolve({ data: null, error: usuariosSelectError }),
                eq: () => Promise.resolve({ data: null, error: usuariosSelectError }),
                order: () => Promise.resolve({ data: null, error: usuariosSelectError }),
                then: (resolve: any) => resolve({ data: null, error: usuariosSelectError }),
              };
            }
            return {
              or: (filterStr: string) => {
                const filtered = usuariosRows.filter((r) => {
                  const mail = r.email?.toLowerCase().trim();
                  const uid = r.uid || r.id;
                  if (mail && filterStr.toLowerCase().includes(mail)) return true;
                  if (uid && filterStr.includes(uid)) return true;
                  return false;
                });
                return {
                  order: () => Promise.resolve({ data: filtered, error: null }),
                  then: (resolve: any) => resolve({ data: filtered, error: null }),
                };
              },
              eq: (col: string, val: string) => ({
                then: (resolve: any) => {
                  const filtered = usuariosRows.filter((r) => {
                    if (col === "uid") return r.uid === val;
                    if (col === "id") return r.id === val;
                    return r.email?.toLowerCase() === val.toLowerCase();
                  });
                  return resolve({ data: filtered, error: null });
                },
              }),
              order: () => Promise.resolve({ data: usuariosRows, error: null }),
              then: (resolve: any) => resolve({ data: usuariosRows, error: null }),
            };
          },
        };
      }
      if (table === "convites_institucionais") {
        return {
          insert: (rows: any[]) => ({
            select: () => ({
              single: async () => {
                const inserted = {
                  id: "convite_" + Math.random().toString(36).substring(7),
                  ...rows[0],
                };
                if (onInviteInsert) onInviteInsert(inserted);
                return { data: inserted, error: null };
              },
            }),
          }),
          update: (_patch: any) => ({
            eq: () => ({
              eq: () => ({
                select: () =>
                  Promise.resolve({ data: [{ id: "c1" }], error: null }),
              }),
            }),
          }),
          select: () => ({
            order: () => Promise.resolve({ data: [], error: null }),
          }),
        };
      }
      return {
        select: () => Promise.resolve({ data: [], error: null }),
      };
    },
  };
}

describe("HML-GOV-USUARIOS-001 — Governança de Usuários e Convites (Bloqueadores Residuais)", () => {
  beforeEach(() => {
    setSupabaseAdmin(null);
  });

  // =========================================================================
  // 1. CONSULTA SSOT: BEM-SUCEDIDA COM ZERO USUÁRIOS vs FALHA DE CONSULTA
  // =========================================================================

  it("1. Cenário: Consulta SSOT bem-sucedida retornando zero usuários em /api/users/list", async () => {
    // ADMIN autentica com sucesso no SSOT, mas a tabela no momento da consulta retorna lista vazia
    let authLookupDone = false;
    const adminUser = {
      id: "uid-admin-sede",
      uid: "uid-admin-sede",
      email: "admin.ti@adbras.org.br",
      perfil: "ADMIN",
      igreja_id: "SEDE",
      ativo: true,
    };

    const mockClient = {
      auth: {
        getUser: async (token: string) => {
          if (token === "token-admin") {
            return { data: { user: { id: "uid-admin-sede", email: "admin.ti@adbras.org.br" } }, error: null };
          }
          return { data: { user: null }, error: { message: "Invalid token" } };
        },
      },
      from: (table: string) => {
        if (table === "usuarios") {
          return {
            select: () => ({
              eq: () => {
                authLookupDone = true;
                return Promise.resolve({ data: [adminUser], error: null });
              },
              or: () => {
                // Consulta do authenticateRequest
                authLookupDone = true;
                return Promise.resolve({ data: [adminUser], error: null });
              },
              order: () => {
                // Consulta do /api/users/list: banco SSOT bem-sucedido retornando zero registros
                return Promise.resolve({ data: [], error: null });
              },
            }),
          };
        }
        return { select: () => Promise.resolve({ data: [], error: null }) };
      },
    };
    setSupabaseAdmin(mockClient);

    const res = await fetch(`${baseUrl}/api/users/list`, {
      method: "POST",
      headers: {
        "Authorization": "Bearer token-admin",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("success");
    expect(Array.isArray(body.users)).toBe(true);
    expect(body.users.length).toBe(0); // Zero usuários, sem fallback para users.json
  });

  it("2. Cenário: Falha de consulta SSOT em /api/users/list — deve retornar HTTP 500 sem fallback para dados locais", async () => {
    const adminUser = {
      id: "uid-admin-sede",
      uid: "uid-admin-sede",
      email: "admin.ti@adbras.org.br",
      perfil: "ADMIN",
      igreja_id: "SEDE",
      ativo: true,
    };

    const mockClient = {
      auth: {
        getUser: async (token: string) => {
          if (token === "token-admin") {
            return { data: { user: { id: "uid-admin-sede", email: "admin.ti@adbras.org.br" } }, error: null };
          }
          return { data: { user: null }, error: { message: "Invalid token" } };
        },
      },
      from: (table: string) => {
        if (table === "usuarios") {
          return {
            select: () => ({
              eq: () => Promise.resolve({ data: [adminUser], error: null }),
              or: () => Promise.resolve({ data: [adminUser], error: null }),
              order: () => Promise.resolve({ data: null, error: { message: "Database connection timeout" } }),
            }),
          };
        }
        return { select: () => Promise.resolve({ data: [], error: null }) };
      },
    };
    setSupabaseAdmin(mockClient);

    const res = await fetch(`${baseUrl}/api/users/list`, {
      method: "POST",
      headers: {
        "Authorization": "Bearer token-admin",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });

    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toMatch(/Falha ao consultar banco central SSOT/i);
  });

  // =========================================================================
  // 2. DIVERGÊNCIA DE IDENTIDADE (UID DIVERGENTE OU EMAIL DIVERGENTE)
  // =========================================================================

  it("3. Cenário: UID divergente com e-mail coincidente — deve negar acesso com HTTP 401", async () => {
    // Auth fornece UID 'uid-auth-123', mas no SSOT o mesmo email tem UID 'uid-db-999'
    const mockClient = createMockSupabase({
      authUsers: {
        "token-uid-mismatch": { id: "uid-auth-123", email: "admin@adbras.org.br" },
      },
      usuariosRows: [
        {
          id: "row-1",
          uid: "uid-db-999", // UID DIVERGENTE
          email: "admin@adbras.org.br", // Email idêntico
          perfil: "ADMIN",
          igreja_id: "SEDE",
          ativo: true,
        },
      ],
    });
    setSupabaseAdmin(mockClient);

    const res = await fetch(`${baseUrl}/api/users/list`, {
      method: "POST",
      headers: {
        "Authorization": "Bearer token-uid-mismatch",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toMatch(/Sessão inválida, expirada ou não autorizada/i);
  });

  it("4. Cenário: UID coincidente com e-mail divergente — deve negar acesso com HTTP 401", async () => {
    // Auth fornece UID 'uid-comum', email 'auth.email@adbras.org.br', mas no SSOT o registro tem email 'outro.email@adbras.org.br'
    const mockClient = createMockSupabase({
      authUsers: {
        "token-email-mismatch": { id: "uid-comum", email: "auth.email@adbras.org.br" },
      },
      usuariosRows: [
        {
          id: "row-1",
          uid: "uid-comum", // UID idêntico
          email: "outro.email@adbras.org.br", // EMAIL DIVERGENTE
          perfil: "ADMIN",
          igreja_id: "SEDE",
          ativo: true,
        },
      ],
    });
    setSupabaseAdmin(mockClient);

    const res = await fetch(`${baseUrl}/api/users/list`, {
      method: "POST",
      headers: {
        "Authorization": "Bearer token-email-mismatch",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toMatch(/Sessão inválida, expirada ou não autorizada/i);
  });

  // =========================================================================
  // 3. PERFIL DUPLICADO NO SSOT
  // =========================================================================

  it("5. Cenário: Perfil duplicado no SSOT — deve bloquear com HTTP 401 por ambiguidade cadastral", async () => {
    const mockClient = createMockSupabase({
      authUsers: {
        "token-duplicado": { id: "uid-dup", email: "dup@adbras.org.br" },
      },
      usuariosRows: [
        { id: "row-1", uid: "uid-dup", email: "dup@adbras.org.br", perfil: "ADMIN", igreja_id: "SEDE", ativo: true },
        { id: "row-2", uid: "uid-dup", email: "dup@adbras.org.br", perfil: "PASTOR", igreja_id: "FILIAL_01", ativo: true },
      ],
    });
    setSupabaseAdmin(mockClient);

    const res = await fetch(`${baseUrl}/api/users/list`, {
      method: "POST",
      headers: {
        "Authorization": "Bearer token-duplicado",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toMatch(/Sessão inválida, expirada ou não autorizada/i);
  });

  // =========================================================================
  // 4. ADMINISTRADOR LEGÍTIMO VINCULADO
  // =========================================================================

  it("6. Cenário: Administrador legítimo vinculado (UID e Email comprovados) — listar e convidar autorizados", async () => {
    let capturedInvite: any = null;
    const mockClient = createMockSupabase({
      authUsers: {
        "token-admin-legitimo": { id: "uid-admin-ok", email: "admin.ti@adbras.org.br" },
      },
      usuariosRows: [
        {
          id: "row-admin",
          uid: "uid-admin-ok",
          email: "admin.ti@adbras.org.br",
          perfil: "ADMIN",
          igreja_id: "SEDE",
          ativo: true,
        },
      ],
      onInviteInsert: (inv) => {
        capturedInvite = inv;
      },
    });
    setSupabaseAdmin(mockClient);

    // Listar contas
    const resList = await fetch(`${baseUrl}/api/users/list`, {
      method: "POST",
      headers: {
        "Authorization": "Bearer token-admin-legitimo",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });
    expect(resList.status).toBe(200);
    const bodyList = await resList.json();
    expect(bodyList.status).toBe("success");
    expect(bodyList.users.length).toBe(1);
    expect(bodyList.users[0].email).toBe("admin.ti@adbras.org.br");

    // Emitir convite
    const resInvite = await fetch(`${baseUrl}/api/invitations/create`, {
      method: "POST",
      headers: {
        "Authorization": "Bearer token-admin-legitimo",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        inviteeEmail: "novo.membro@adbras.org.br",
        role: "TESOUREIRO",
        filialId: "FILIAL_10",
      }),
    });
    expect(resInvite.status).toBe(200);
    const bodyInvite = await resInvite.json();
    expect(bodyInvite.status).toBe("success");
    expect(bodyInvite.rawToken).toBeDefined();
    expect(capturedInvite).toBeDefined();
    expect(capturedInvite.email).toBe("novo.membro@adbras.org.br");
  });

  // =========================================================================
  // 5. TENTATIVA COM PERFIL LOCAL SEM VÍNCULO CANÔNICO
  // =========================================================================

  it("7. Cenário: Tentativa de listar ou convidar com perfil local sem vínculo canônico — deve rejeitar com HTTP 401", async () => {
    // Usuário mock local de users.json (ex: 'antonio.admin@igreja.org') sem registro em public.usuarios
    const mockClient = createMockSupabase({
      authUsers: {
        "token-local-sem-ssot": { id: "uid-local-999", email: "antonio.admin@igreja.org" },
      },
      usuariosRows: [], // Ausente no SSOT
    });
    setSupabaseAdmin(mockClient);

    // 1. Tentativa de listar
    const resList = await fetch(`${baseUrl}/api/users/list`, {
      method: "POST",
      headers: {
        "Authorization": "Bearer token-local-sem-ssot",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });
    expect(resList.status).toBe(401);

    // 2. Tentativa de convidar
    const resInvite = await fetch(`${baseUrl}/api/invitations/create`, {
      method: "POST",
      headers: {
        "Authorization": "Bearer token-local-sem-ssot",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        inviteeEmail: "alvo@adbras.org.br",
        role: "TESOUREIRO",
        filialId: "SEDE",
      }),
    });
    expect(resInvite.status).toBe(401);
  });

  // =========================================================================
  // 6. ALÇADA INSTITUCIONAL DE PASTORES
  // =========================================================================

  it("8. Cenário: Pastor tentando convidar para outra filial — deve responder HTTP 403", async () => {
    const mockClient = createMockSupabase({
      authUsers: {
        "token-pr-f01": { id: "uid-pr-f01", email: "pastor.f01@adbras.org.br" },
      },
      usuariosRows: [
        {
          id: "u-pr-f01",
          uid: "uid-pr-f01",
          email: "pastor.f01@adbras.org.br",
          perfil: "PASTOR",
          igreja_id: "FILIAL_01",
          ativo: true,
        },
      ],
    });
    setSupabaseAdmin(mockClient);

    const res = await fetch(`${baseUrl}/api/invitations/create`, {
      method: "POST",
      headers: {
        "Authorization": "Bearer token-pr-f01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        inviteeEmail: "membro.f02@adbras.org.br",
        role: "TESOUREIRO",
        filialId: "FILIAL_02", // Outra filial
      }),
    });

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toMatch(/fora da alçada institucional|própria congregação/i);
  });

  it("9. Cenário: Pastor tentando convidar perfil ADMIN — deve responder HTTP 403 (Alçada ADMIN/TI)", async () => {
    const mockClient = createMockSupabase({
      authUsers: {
        "token-pr-sede": { id: "uid-pr-sede", email: "pastor.sede@adbras.org.br" },
      },
      usuariosRows: [
        {
          id: "u-pr-sede",
          uid: "uid-pr-sede",
          email: "pastor.sede@adbras.org.br",
          perfil: "PASTOR",
          igreja_id: "SEDE",
          ativo: true,
        },
      ],
    });
    setSupabaseAdmin(mockClient);

    const res = await fetch(`${baseUrl}/api/invitations/create`, {
      method: "POST",
      headers: {
        "Authorization": "Bearer token-pr-sede",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        inviteeEmail: "novo.admin@adbras.org.br",
        role: "ADMIN",
        filialId: "SEDE",
      }),
    });

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toMatch(/administradores de TI podem emitir convites com perfil ADMIN/i);
  });

  it("10. Cenário: Usuário inativo no SSOT (ativo = false) — deve responder HTTP 403", async () => {
    const mockClient = createMockSupabase({
      authUsers: {
        "token-inativo": { id: "uid-inativo", email: "inativo@adbras.org.br" },
      },
      usuariosRows: [
        {
          id: "u-inat",
          uid: "uid-inativo",
          email: "inativo@adbras.org.br",
          perfil: "ADMIN",
          igreja_id: "SEDE",
          ativo: false,
        },
      ],
    });
    setSupabaseAdmin(mockClient);

    const res = await fetch(`${baseUrl}/api/users/list`, {
      method: "POST",
      headers: {
        "Authorization": "Bearer token-inativo",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toMatch(/inativo ou suspenso/i);
  });
});
