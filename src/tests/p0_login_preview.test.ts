import { describe, it, expect, beforeEach } from 'vitest';
import { databaseService, resetLocalStoreForTests } from '../lib/databaseService';

describe('P0 — Validação de Login e Autenticação para os 7 Perfis Institucionais', () => {
  const perfisInstitucionais = [
    { nome: 'Admin / TI', email: 'nelson.aline@gmail.com', role: 'ADMIN', filial: 'SEDE' },
    { nome: 'Pastor Presidente', email: 'marcos.presidente@igreja.org', role: 'PASTOR', filial: 'SEDE' },
    { nome: 'Tesoureiro da Sede', email: 'tesoureiro.sede@adbras.org.br', role: 'TESOUREIRO', filial: 'SEDE' },
    { nome: 'Segundo Tesoureiro da Sede', email: 'tesouraria2.sede@adbras.org.br', role: 'SEGUNDO_TESOUREIRO', filial: 'SEDE' },
    { nome: 'Tesoureiro de Congregação', email: 'alineroberta1975@gmail.com', role: 'TESOUREIRO', filial: 'FILIAL_10' },
    { nome: 'Segundo Tesoureiro de Congregação', email: 'tesoureiro2.f10@adbras.org.br', role: 'SEGUNDO_TESOUREIRO', filial: 'FILIAL_10' },
    { nome: 'Dirigente Local', email: 'olhosdelincese@gmail.com', role: 'DIRIGENTE_LOCAL', filial: 'FILIAL_10' }
  ];

  beforeEach(() => {
    resetLocalStoreForTests();
  });

  perfisInstitucionais.forEach(({ nome, email, role, filial }) => {
    it(`deve autenticar via sandbox de preview o perfil de ${nome} (${role} • ${filial})`, async () => {
      const originalEnv = process.env.NODE_ENV;
      try {
        process.env.NODE_ENV = 'development';
        const user = await databaseService.authenticateSandboxUser(email);
        expect(user).toBeDefined();
        expect(user.email.toLowerCase()).toBe(email.toLowerCase());
        expect(user.role).toBe(role);
        expect(user.filialId).toBe(filial);
        expect(user.ativo).toBe(true);
      } finally {
        process.env.NODE_ENV = originalEnv;
      }
    });
  });

  it('CRITÉRIO 1 — Estanqueidade de Competência (2026-11): rejeita ou filtra lançamentos de outubro (2026-10) na competência de novembro (2026-11)', async () => {
    const receitas = await databaseService.getReceitas();
    const despesas = await databaseService.getDespesas();

    const competenciaAtiva = '2026-11';
    const receitasNovembro = receitas.filter(r => {
      const comp = r.competenciaContabil || (r.data ? r.data.substring(0, 7) : '');
      return comp === competenciaAtiva;
    });

    const despesasNovembro = despesas.filter(d => {
      const comp = d.competenciaContabil || (d.data ? d.data.substring(0, 7) : '');
      return comp === competenciaAtiva;
    });

    const possuiOutubroRec = receitasNovembro.some(r => r.data.startsWith('2026-10') || r.competenciaContabil === '2026-10');
    const possuiOutubroDesp = despesasNovembro.some(d => d.data.startsWith('2026-10') || d.competenciaContabil === '2026-10');

    expect(possuiOutubroRec).toBe(false);
    expect(possuiOutubroDesp).toBe(false);
  });

  it('CRITÉRIO 1 — Bloqueia inclusão de lançamento com data divergente da competência', async () => {
    await expect(
      databaseService.addReceita({
        filialId: 'SEDE',
        data: '2026-10-10',
        categoria: 'Dízimos',
        descricao: 'Teste outubro em novembro',
        valor: 100,
        formaPagamento: 'PIX',
        competenciaContabil: '2026-11'
      })
    ).rejects.toThrow();
  });
});

