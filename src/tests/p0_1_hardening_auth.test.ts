import { describe, it, expect, beforeEach, beforeAll, afterAll } from 'vitest';
import fs from 'fs';
import path from 'path';
import http from 'http';
import app from '../../server';
import { databaseService, resetLocalStoreForTests } from '../lib/databaseService';
import { can, canAccessTab, Permission } from '../lib/permissions';
import { listUsers } from '../mockData';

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
  await new Promise<void>((resolve, reject) => {
    server.close(err => (err ? reject(err) : resolve()));
  });
});

describe('LOTE P0.1 — Hardening de Autenticação e Segurança', () => {
  beforeEach(() => {
    resetLocalStoreForTests();
  });

  it('1. Seleção rápida permitida no Preview (endpoint isolado e authenticateSandboxUser)', async () => {
    const originalNodeEnv = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = 'development';
      const user = await databaseService.authenticateSandboxUser('nelson.aline@gmail.com');
      expect(user).toBeDefined();
      expect(user.role).toBe('ADMIN');
      expect(user.filialId).toBe('SEDE');

      const res = await fetch(`${baseUrl}/api/auth/preview-sandbox-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'alineroberta1975@gmail.com' })
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.authSource).toBe('preview_sandbox');
      expect(body.user.role).toBe('TESOUREIRO');
      expect(body.user.filialId).toBe('FILIAL_10');
    } finally {
      process.env.NODE_ENV = originalNodeEnv;
    }
  });

  it('2. Seleção rápida bloqueada em Production (cliente e servidor HTTP 403)', async () => {
    const originalNodeEnv = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = 'production';
      await expect(
        databaseService.authenticateSandboxUser('nelson.aline@gmail.com')
      ).rejects.toThrowError(/produção/i);

      await expect(
        databaseService.setTestCredential('nelson.aline@gmail.com', 'Qualquer123')
      ).rejects.toThrowError(/produção/i);

      const res = await fetch(`${baseUrl}/api/auth/preview-sandbox-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'nelson.aline@gmail.com' })
      });
      expect(res.status).toBe(403);
    } finally {
      process.env.NODE_ENV = originalNodeEnv;
    }
  });

  it('3. Ausência de senha padrão literal ou compartilhada no código de interface, catálogo e autenticação frontend', () => {
    const filesToInspect = [
      path.join(process.cwd(), 'src/components/Login.tsx'),
      path.join(process.cwd(), 'src/lib/databaseService.ts'),
      path.join(process.cwd(), 'src/mockData.ts')
    ];

    const forbiddenPatterns = [
      'AdBras@2026',
      'Password@2026',
      'DEFAULT_CREDENTIAL_PASS'
    ];

    for (const filePath of filesToInspect) {
      const content = fs.readFileSync(filePath, 'utf8');
      for (const pattern of forbiddenPatterns) {
        expect(content).not.toContain(pattern);
      }
    }
  });

  it('4. Impossibilidade de autenticar como outro perfil ou identidade arbitrária sem validação', async () => {
    const originalNodeEnv = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = 'development';
      // E-mail fora da allowlist de preview deve ser rejeitado tanto no cliente quanto no servidor
      await expect(
        databaseService.authenticateSandboxUser('atacante@externo.org')
      ).rejects.toThrowError(/não autorizada/i);

      const res = await fetch(`${baseUrl}/api/auth/preview-sandbox-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'atacante@externo.org', role: 'ADMIN', filialId: 'SEDE' })
      });
      expect(res.status).toBe(403);

      // Tentativa de forjar role/filialId no payload não altera o perfil retornado pelo servidor
      const forgeRes = await fetch(`${baseUrl}/api/auth/preview-sandbox-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'olhosdelincese@gmail.com',
          role: 'ADMIN',
          filialId: 'SEDE'
        })
      });
      expect(forgeRes.status).toBe(200);
      const forgeBody = await forgeRes.json();
      expect(forgeBody.user.role).toBe('DIRIGENTE_LOCAL');
      expect(forgeBody.user.filialId).toBe('FILIAL_10');
    } finally {
      process.env.NODE_ENV = originalNodeEnv;
    }
  });

  it('5. Preservação integral das permissões RBAC dos sete papéis institucionais', () => {
    const admin = listUsers.find(u => u.role === 'ADMIN' && u.filialId === 'SEDE')!;
    const pastor = listUsers.find(u => u.role === 'PASTOR' && u.filialId === 'SEDE')!;
    const tesSede = listUsers.find(u => u.role === 'TESOUREIRO' && u.filialId === 'SEDE')!;
    const tes2Sede = listUsers.find(u => u.role === 'SEGUNDO_TESOUREIRO' && u.filialId === 'SEDE')!;
    const tesFilial = listUsers.find(u => u.role === 'TESOUREIRO' && u.filialId === 'FILIAL_10')!;
    const tes2Filial = listUsers.find(u => u.role === 'SEGUNDO_TESOUREIRO' && u.filialId === 'FILIAL_10')!;
    const dirLocal = listUsers.find(u => u.role === 'DIRIGENTE_LOCAL' && u.filialId === 'FILIAL_10')!;

    expect(admin && pastor && tesSede && tes2Sede && tesFilial && tes2Filial && dirLocal).toBeTruthy();

    expect(can(admin, Permission.SETTINGS_USERS)).toBe(true);
    expect(can(admin, Permission.HOMOLOGAR_PRESTACAO_SEDE)).toBe(false);
    expect(can(pastor, Permission.SETTINGS_USERS)).toBe(true);
    expect(can(pastor, Permission.HOMOLOGAR_PRESTACAO_SEDE)).toBe(false);

    expect(can(tesSede, Permission.LANCAR_RECEITA)).toBe(true);
    expect(can(tesSede, Permission.HOMOLOGAR_PRESTACAO_SEDE)).toBe(true);
    expect(can(tes2Sede, Permission.LANCAR_RECEITA)).toBe(true);
    expect(can(tes2Sede, Permission.HOMOLOGAR_PRESTACAO_SEDE)).toBe(true);

    expect(can(tesFilial, Permission.LANCAR_RECEITA)).toBe(false);
    expect(can(tesFilial, Permission.HOMOLOGAR_PRESTACAO_SEDE)).toBe(false);
    expect(canAccessTab(tesFilial, 'tesouraria-facil')).toBe(true);
    expect(canAccessTab(tesFilial, 'prestacoes')).toBe(true);
    expect(canAccessTab(tesFilial, 'relatorios')).toBe(true);

    expect(can(tes2Filial, Permission.LANCAR_RECEITA)).toBe(false);
    expect(can(tes2Filial, Permission.HOMOLOGAR_PRESTACAO_SEDE)).toBe(false);
    expect(canAccessTab(tes2Filial, 'prestacoes')).toBe(true);

    expect(can(dirLocal, Permission.DAR_CIENCIA_DIRIGENTE)).toBe(true);
    expect(can(dirLocal, Permission.LANCAR_DESPESA)).toBe(false);
  });

  it('6. Autenticação normal com credenciais individuais e rejeição de senha incorreta', async () => {
    const senhaIndividual = ['TesteInd', '2026!'].join('#');
    await databaseService.setTestCredential('nelson.aline@gmail.com', senhaIndividual);

    const user = await databaseService.authenticateLocalUser('nelson.aline@gmail.com', senhaIndividual);
    expect(user.email).toBe('nelson.aline@gmail.com');
    expect(user.role).toBe('ADMIN');

    await expect(
      databaseService.authenticateLocalUser('nelson.aline@gmail.com', 'SenhaErrada123')
    ).rejects.toThrowError(/inválidas/i);

    // Usuário sem credencial explicitamente cadastrada não entra com senha padrão
    await expect(
      databaseService.authenticateLocalUser('alineroberta1975@gmail.com', senhaIndividual)
    ).rejects.toThrowError(/inválidas/i);
  });
});
