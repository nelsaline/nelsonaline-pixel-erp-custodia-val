import { describe, it, expect, beforeEach, beforeAll, afterAll, vi } from 'vitest';
import http from 'http';
import {
  calcularPosicaoFinanceiraSegregada,
  validarAutorizacaoIsencaoRepasse,
  isReceitaIsentaRepasse,
  validarCertificadoAbertura
} from '../utils/financeiroSegregado';
import {
  STORAGE_CLASSIFICATION_MAP,
  readSafeStorage,
  writeSafeStorage,
  writeCacheWithMeta,
  readCacheWithMeta,
  isCacheStale,
  assertDadosLocaisNaoSubstituemSSOT,
  resetSafeMemoryStorage,
  rawStorageSet
} from '../utils/safeStorage';
import { syncService } from '../services/SyncService';
import { databaseService, resetLocalStoreForTests } from '../lib/databaseService';
import { getPersistenceProvider } from '../lib/persistenceProvider';
import { listUsers } from '../mockData';
import { AberturaFinanceiraUnidade, AuditoriaLog, Despesa, PrestacaoContas, Receita, User } from '../types';
import app, { setSupabaseAdmin } from '../../server';

const getUser = (id: string): User => {
  const found = listUsers.find(u => u.id === id);
  if (!found) throw new Error(`Usuário ${id} não encontrado.`);
  return found;
};

let server: http.Server;
let baseUrl: string;

describe('HYDROGEN — Hardening Final das 5 Frentes Críticas', () => {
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

  beforeEach(() => {
    setSupabaseAdmin(null);
    resetLocalStoreForTests();
    resetSafeMemoryStorage();
  });

  describe('FRENTE 1 — Autorização de Isenção de Repasse (Zero Bypass)', () => {
    it('1.1 Rejeita ator ausente, UID falsificado, papel falsificado, usuário sem permissão Sede e documento ausente', async () => {
      const sedeTes = getUser('u_sede_tes');
      const f10Tes = getUser('u_aline_f10');
      const sedeAdmin = getUser('u_nelson');
      const sedePastor = getUser('usr_pastor');
      const f10Dir = getUser('u_olhos_f10');

      // 1) Ator ausente
      const rNoActor = validarAutorizacaoIsencaoRepasse(
        {
          isIsentaRepasse: true,
          isencaoAutorizadaPor: 'Forjado',
          isencaoAutorizadaPorUid: 'u_sede_tes',
          isencaoAutorizadaPorRole: 'TESOUREIRO',
          motivoIsencao: 'Convênio válido',
          documentoRefIsencao: 'Ata 01/2026'
        },
        undefined
      );
      expect(rNoActor.autorizada).toBe(false);
      expect(rNoActor.motivoRecusa).toMatch(/Ator autenticado obrigatório/i);

      // 2) UID falsificado
      const rSpoofUid = validarAutorizacaoIsencaoRepasse(
        {
          isIsentaRepasse: true,
          isencaoAutorizadaPorUid: 'uid_outro_usuario',
          motivoIsencao: 'Tentativa UID forjado',
          documentoRefIsencao: 'Ata 02/2026'
        },
        sedeTes
      );
      expect(rSpoofUid.autorizada).toBe(false);
      expect(rSpoofUid.motivoRecusa).toMatch(/UID autorizador/i);

      // 3) Papel falsificado
      const rSpoofRole = validarAutorizacaoIsencaoRepasse(
        {
          isIsentaRepasse: true,
          isencaoAutorizadaPorRole: 'ADMIN',
          motivoIsencao: 'Tentativa role forjado',
          documentoRefIsencao: 'Ata 03/2026'
        },
        sedeTes
      );
      expect(rSpoofRole.autorizada).toBe(false);
      expect(rSpoofRole.motivoRecusa).toMatch(/Papel autorizador/i);

      // 4) Usuários sem permissão institucional de Tesouraria da Sede
      for (const unauthorized of [f10Tes, sedeAdmin, sedePastor, f10Dir]) {
        const res = validarAutorizacaoIsencaoRepasse(
          {
            isIsentaRepasse: true,
            motivoIsencao: 'Convênio qualquer',
            documentoRefIsencao: 'Ata 04/2026'
          },
          unauthorized
        );
        expect(res.autorizada).toBe(false);
      }

      // 5) Documento ausente
      const rNoDoc = validarAutorizacaoIsencaoRepasse(
        {
          isIsentaRepasse: true,
          motivoIsencao: 'Motivo longo válido'
        },
        sedeTes
      );
      expect(rNoDoc.autorizada).toBe(false);
      expect(rNoDoc.motivoRecusa).toMatch(/Referência documental/i);

      // 6) addReceita e retificarReceita rejeitam sem gravar isenção irregular
      await expect(
        databaseService.addReceita({
          data: '2026-11-10',
          filialId: 'FILIAL_10',
          categoria: 'Outras Entradas',
          valor: 500,
          formaPagamento: 'PIX',
          meioFinanceiro: 'CONTA_BANCARIA',
          descricao: 'Sem ator',
          isIsentaRepasse: true,
          motivoIsencao: 'Convênio sem ator',
          documentoRefIsencao: 'Ata 05/2026'
        })
      ).rejects.toThrow(/Ator autenticado obrigatório/i);

      const recOrd = await databaseService.addReceita(
        {
          data: '2026-11-10',
          filialId: 'FILIAL_10',
          categoria: 'Dízimos',
          valor: 300,
          formaPagamento: 'PIX',
          meioFinanceiro: 'CONTA_BANCARIA',
          descricao: 'Receita comum'
        },
        sedeTes
      );

      await expect(
        databaseService.retificarReceita(
          recOrd.id,
          'Tentativa de isenção sem documento na retificação',
          sedeTes.name,
          {
            valor: 300,
            isIsentaRepasse: true,
            motivoIsencao: 'Tentativa sem documento'
          },
          sedeTes
        )
      ).rejects.toThrow(/Isenção de repasse rejeitada na retificação/i);

      // isReceitaIsentaRepasse rejeita registro com papel ADMIN (mesmo com todos os demais campos)
      const recAdminFake: Receita = {
        ...recOrd,
        isIsentaRepasse: true,
        isencaoAutorizadaPor: 'Admin Geral',
        isencaoAutorizadaPorUid: 'u_nelson',
        isencaoAutorizadaPorRole: 'ADMIN',
        motivoIsencao: 'Bypass Admin',
        documentoRefIsencao: 'Ata 06/2026'
      };
      expect(isReceitaIsentaRepasse(recAdminFake.categoria, recAdminFake.descricao, recAdminFake)).toBe(false);
    });

    it('1.2 Endpoint /api/lancamentos/receita bloqueia UID falsificado, papel falsificado, usuário sem permissão Sede e documento ausente', async () => {
      const usersByToken: Record<string, any> = {
        'tok-sede': {
          id: 'u_sede_tes',
          uid: 'u_sede_tes',
          email: 'adbrasparaibatesourariasede@gmail.com',
          nome: 'Tesouraria Sede AD Brás PB',
          perfil: 'TESOUREIRO',
          igreja_id: 'SEDE',
          ativo: true
        },
        'tok-f10': {
          id: 'u_aline_f10',
          uid: 'u_aline_f10',
          email: 'alineroberta1975@gmail.com',
          nome: 'Aline Roberta',
          perfil: 'TESOUREIRO',
          igreja_id: 'FILIAL_10',
          ativo: true
        },
        'tok-admin': {
          id: 'u_nelson',
          uid: 'u_nelson',
          email: 'nelson.aline@gmail.com',
          nome: 'Nelson Admin',
          perfil: 'ADMIN',
          igreja_id: 'SEDE',
          ativo: true
        }
      };

      const insertedRows: any[] = [];
      const mockClient: any = {
        auth: {
          getUser: async (token: string) => {
            const row = usersByToken[token];
            if (!row) return { data: { user: null }, error: { message: 'invalid' } };
            return { data: { user: { id: row.id, email: row.email } }, error: null };
          }
        },
        from: (table: string) => ({
          select: () => ({
            or: (expr: string) => {
              const found = Object.values(usersByToken).find(
                u => expr.includes(u.id) || expr.includes(u.email)
              );
              return Promise.resolve({ data: found ? [found] : [], error: null });
            },
            eq: (col: string, val: string) => {
              if (table !== 'usuarios') return Promise.resolve({ data: [], error: null });
              const found = Object.values(usersByToken).filter(u =>
                col === 'uid' ? u.uid === val : col === 'id' ? u.id === val : u.email === val
              );
              return Promise.resolve({ data: found, error: null });
            }
          }),
          insert: async (rows: any[]) => {
            if (table === 'receitas') insertedRows.push(...rows);
            return { error: null };
          }
        })
      };
      setSupabaseAdmin(mockClient);

      const postReceita = (token: string | null, receita: any) =>
        fetch(`${baseUrl}/api/lancamentos/receita`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          body: JSON.stringify({ receita })
        });

      // Sem ator (sem token) -> 401
      const resNoAuth = await postReceita(null, {
        filialId: 'FILIAL_10',
        data: '2026-11-12',
        valor: 200,
        isIsentaRepasse: true,
        motivoIsencao: 'Convênio',
        documentoRefIsencao: 'Ata 01/2026'
      });
      expect(resNoAuth.status).toBe(401);

      // Usuário sem permissão Sede (Tesoureiro Filial / Admin Sede) -> 403
      const resFilial = await postReceita('tok-f10', {
        filialId: 'FILIAL_10',
        data: '2026-11-12',
        valor: 200,
        isIsentaRepasse: true,
        motivoIsencao: 'Convênio',
        documentoRefIsencao: 'Ata 01/2026'
      });
      expect(resFilial.status).toBe(403);

      const resAdmin = await postReceita('tok-admin', {
        filialId: 'FILIAL_10',
        data: '2026-11-12',
        valor: 200,
        isIsentaRepasse: true,
        motivoIsencao: 'Convênio',
        documentoRefIsencao: 'Ata 01/2026'
      });
      expect(resAdmin.status).toBe(403);

      // UID falsificado no payload -> 403
      const resSpoofUid = await postReceita('tok-sede', {
        filialId: 'FILIAL_10',
        data: '2026-11-12',
        valor: 200,
        categoria: 'Outras Entradas',
        isIsentaRepasse: true,
        isencaoAutorizadaPorUid: 'u_uid_falsificado',
        motivoIsencao: 'Convênio válido',
        documentoRefIsencao: 'Ata 01/2026'
      });
      expect(resSpoofUid.status).toBe(403);

      // Papel falsificado no payload -> 403
      const resSpoofRole = await postReceita('tok-sede', {
        filialId: 'FILIAL_10',
        data: '2026-11-12',
        valor: 200,
        categoria: 'Outras Entradas',
        isIsentaRepasse: true,
        isencaoAutorizadaPorRole: 'PASTOR',
        motivoIsencao: 'Convênio válido',
        documentoRefIsencao: 'Ata 01/2026'
      });
      expect(resSpoofRole.status).toBe(403);

      // Documento ausente -> 400
      const resNoDoc = await postReceita('tok-sede', {
        filialId: 'FILIAL_10',
        data: '2026-11-12',
        valor: 200,
        categoria: 'Outras Entradas',
        isIsentaRepasse: true,
        motivoIsencao: 'Convênio sem documento'
      });
      expect(resNoDoc.status).toBe(400);

      // Nenhuma das tentativas inválidas gravou no SSOT
      expect(insertedRows.length).toBe(0);
    });
  });

  describe('FRENTE 2 — Certificado de Abertura: Autenticidade e Origem no SSOT', () => {
    it('2.1 Endpoint /api/certificados/abertura valida existência, unidade/competência, alçada, composição e trilha de auditoria no SSOT', async () => {
      const sedeRow = {
        id: 'u_sede_tes',
        uid: 'u_sede_tes',
        email: 'adbrasparaibatesourariasede@gmail.com',
        nome: 'Tesouraria Sede AD Brás PB',
        perfil: 'TESOUREIRO',
        igreja_id: 'SEDE',
        ativo: true
      };

      // 1) Sem SSOT (modo contingência) -> 503 fail-closed (zero fallback local)
      const res503 = await fetch(`${baseUrl}/api/certificados/abertura?filialId=FILIAL_10&competencia=2026-11`, {
        headers: { Authorization: 'Bearer tok-sede' }
      });
      expect(res503.status).toBe(503);

      let ssotAberturas: any[] = [];
      let ssotLogs: any[] = [];

      const mockClient: any = {
        auth: {
          getUser: async (token: string) => {
            if (token === 'tok-sede') {
              return { data: { user: { id: 'u_sede_tes', email: 'adbrasparaibatesourariasede@gmail.com' } }, error: null };
            }
            return { data: { user: null }, error: { message: 'invalid' } };
          }
        },
        from: (table: string) => ({
          select: () => {
            if (table === 'usuarios') {
              return {
                or: () => Promise.resolve({ data: [sedeRow], error: null }),
                eq: (col: string, val: string) =>
                  Promise.resolve({
                    data: [sedeRow].filter(u =>
                      col === 'uid' ? u.uid === val : col === 'id' ? u.id === val : u.email === val
                    ),
                    error: null
                  })
              };
            }
            const chain: any = {
              or: () => Promise.resolve({ data: [], error: null }),
              eq: () => chain,
              then: (resolve: any) =>
                resolve({
                  data: table === 'aberturas_unidade' ? ssotAberturas : table === 'auditoria_logs' ? ssotLogs : [],
                  error: null
                })
            };
            return chain;
          }
        })
      };
      setSupabaseAdmin(mockClient);

      // 2) Certificado ausente no SSOT -> 404
      const res404 = await fetch(`${baseUrl}/api/certificados/abertura?filialId=FILIAL_10&competencia=2026-11`, {
        headers: { Authorization: 'Bearer tok-sede' }
      });
      expect(res404.status).toBe(404);

      // 3) Origem CACHE_LOCAL -> 422
      ssotAberturas = [
        {
          id: 'ab_f10_cache',
          filial_id: 'FILIAL_10',
          competencia: '2026-11',
          saldo_inicial: 57.3,
          saldo_inicial_fisico: 57.3,
          saldo_inicial_banco: 0,
          certificador: 'Tesouraria Sede AD Brás PB',
          certificador_uid: 'u_sede_tes',
          certificador_role: 'TESOUREIRO',
          origem_fonte: 'CACHE_LOCAL',
          hash_certificado: 'SSOT-ABC123',
          documento_ref: 'Livro-Caixa Outubro/2026'
        }
      ];
      ssotLogs = [{ id: 'log_1', acao: 'ab_f10_cache SSOT-ABC123' }];
      const resCacheLocal = await fetch(`${baseUrl}/api/certificados/abertura?filialId=FILIAL_10&competencia=2026-11`, {
        headers: { Authorization: 'Bearer tok-sede' }
      });
      expect(resCacheLocal.status).toBe(422);

      // 4) Certificador sem alçada (ADMIN) -> 422
      ssotAberturas = [
        {
          id: 'ab_f10_admin',
          filial_id: 'FILIAL_10',
          competencia: '2026-11',
          saldo_inicial: 57.3,
          saldo_inicial_fisico: 57.3,
          saldo_inicial_banco: 0,
          certificador: 'Admin Geral',
          certificador_uid: 'u_nelson',
          certificador_role: 'ADMIN',
          origem_fonte: 'SSOT_OFICIAL',
          hash_certificado: 'SSOT-ADM123',
          documento_ref: 'Livro-Caixa Outubro/2026'
        }
      ];
      ssotLogs = [{ id: 'log_2', acao: 'ab_f10_admin SSOT-ADM123' }];
      const resBadRole = await fetch(`${baseUrl}/api/certificados/abertura?filialId=FILIAL_10&competencia=2026-11`, {
        headers: { Authorization: 'Bearer tok-sede' }
      });
      expect(resBadRole.status).toBe(422);

      // 5) Sem trilha de auditoria -> 422
      ssotAberturas = [
        {
          id: 'ab_f10_ok',
          filial_id: 'FILIAL_10',
          competencia: '2026-11',
          saldo_inicial: 57.3,
          saldo_inicial_fisico: 57.3,
          saldo_inicial_banco: 0,
          certificador: 'Tesouraria Sede AD Brás PB',
          certificador_uid: 'u_sede_tes',
          certificador_role: 'TESOUREIRO',
          origem_fonte: 'SSOT_OFICIAL',
          hash_certificado: 'SSOT-REALHASH01',
          documento_ref: 'Livro-Caixa Outubro/2026 Homologado'
        }
      ];
      ssotLogs = [];
      const resNoAudit = await fetch(`${baseUrl}/api/certificados/abertura?filialId=FILIAL_10&competencia=2026-11`, {
        headers: { Authorization: 'Bearer tok-sede' }
      });
      expect(resNoAudit.status).toBe(422);

      // 6) Certificado autêntico no SSOT com trilha verificável -> 200
      ssotLogs = [
        {
          id: 'log_cert_01',
          acao: '[CERTIFICADO ABERTURA REGISTRADO] FILIAL_10/2026-11 (ab_f10_ok) Hash: SSOT-REALHASH01'
        }
      ];
      const resOk = await fetch(`${baseUrl}/api/certificados/abertura?filialId=FILIAL_10&competencia=2026-11`, {
        headers: { Authorization: 'Bearer tok-sede' }
      });
      expect(resOk.status).toBe(200);
      const bodyOk = await resOk.json();
      expect(bodyOk.ssotVerified).toBe(true);
      expect(bodyOk.certificado.saldoInicialFisico).toBe(57.3);
      expect(bodyOk.certificado.origemFonte).toBe('SSOT_OFICIAL');
      expect(bodyOk.certificado.certificadorUid).toBe('u_sede_tes');
    });

    it('2.2 databaseService.verificarCertificadoOficialSSOT falha fechado sem token ou quando SSOT indisponível (sem fallback local)', async () => {
      await expect(
        databaseService.verificarCertificadoOficialSSOT('FILIAL_10', '2026-11')
      ).rejects.toThrow(/CERTIFICADO_SSOT_NAO_AUTENTICADO/);

      const origFetch = globalThis.fetch;
      try {
        globalThis.fetch = vi.fn().mockRejectedValue(new Error('ECONNREFUSED')) as any;
        await expect(
          databaseService.verificarCertificadoOficialSSOT('FILIAL_10', '2026-11', 'tok-sede')
        ).rejects.toThrow(/CERTIFICADO_SSOT_INDISPONIVEL/);

        globalThis.fetch = vi.fn().mockResolvedValue({
          ok: false,
          status: 503,
          json: async () => ({ error: 'Servidor em contingência', contingencyMode: true })
        }) as any;
        await expect(
          databaseService.verificarCertificadoOficialSSOT('FILIAL_10', '2026-11', 'tok-sede')
        ).rejects.toThrow(/CERTIFICADO_SSOT_BLOQUEADO/);
      } finally {
        globalThis.fetch = origFetch;
      }

      // saveAbertura com ator Sede grava UID/role/hash e trilha; bloqueia não-Sede
      const sedeTes = getUser('u_sede_tes');
      const f10Tes = getUser('u_aline_f10');
      await expect(
        databaseService.saveAbertura(
          {
            id: 'ab_f01_2026_11',
            filialId: 'FILIAL_01',
            competencia: '2026-11',
            saldoInicial: 100,
            saldoInicialFisico: 100,
            saldoInicialBanco: 0,
            documentoRef: 'Ata 10/2026'
          },
          f10Tes
        )
      ).rejects.toThrow(/Acesso negado/i);

      await databaseService.saveAbertura(
        {
          id: 'ab_f01_2026_11',
          filialId: 'FILIAL_01',
          competencia: '2026-11',
          saldoInicial: 100,
          saldoInicialFisico: 100,
          saldoInicialBanco: 0,
          documentoRef: 'Ata 10/2026 Homologada'
        },
        sedeTes
      );
      const abs = await databaseService.getAberturas();
      const saved = abs.find(a => a.id === 'ab_f01_2026_11');
      const logs = await databaseService.getAuditoriaLogs();
      const checkStrict = validarCertificadoAbertura(saved, {
        expectedFilialId: 'FILIAL_01',
        expectedCompetencia: '2026-11',
        requireOfficialOrigin: true,
        requireCertificadorAutorizado: true,
        auditLogs: logs as AuditoriaLog[]
      });
      expect(checkStrict.valido).toBe(true);
    });
  });

  describe('FRENTE 3 — safeStorage e Fronteira entre Cache Local e SSOT', () => {
    it('3.1 Classifica chaves de storage e bloqueia cache vazio [], ausente, corrompido, erro de leitura/escrita, obsoleto e divergência de sync', async () => {
      // Nenhuma chave local tem permissão para certificar saldo, homologar abertura ou liberar custódia
      for (const spec of Object.values(STORAGE_CLASSIFICATION_MAP)) {
        expect(spec.podeCertificarSaldo).toBe(false);
        expect(spec.podeHomologarAbertura).toBe(false);
        expect(spec.podeLiberarCustodia).toBe(false);
      }

      // Lista vazia local [] JAMAIS certifica saldo zero
      writeSafeStorage('st_aberturas_unidade', []);
      const emptyRead = readSafeStorage<AberturaFinanceiraUnidade[]>('st_aberturas_unidade', Array.isArray);
      expect(emptyRead.status).toBe('FOUND');
      expect(() =>
        assertDadosLocaisNaoSubstituemSSOT({
          key: 'st_aberturas_unidade',
          cacheStatus: 'FOUND',
          itemCount: 0,
          ssotDisponivel: true,
          operacao: 'CERTIFICAR_SALDO'
        })
      ).toThrow(/CACHE_VAZIO_NAO_CERTIFICA/);

      // SSOT indisponível bloqueia mesmo com itens em cache
      expect(() =>
        assertDadosLocaisNaoSubstituemSSOT({
          key: 'st_aberturas_unidade',
          cacheStatus: 'FOUND',
          itemCount: 2,
          ssotDisponivel: false,
          operacao: 'HOMOLOGAR_ABERTURA'
        })
      ).toThrow(/SSOT_REQUIRED_CACHE_BLOCKED/);

      // Cache obsoleto bloqueado
      writeCacheWithMeta('st_aberturas_unidade', [{ id: 'ab_1' }], {
        syncedAt: '2026-01-01T00:00:00.000Z',
        ssotHash: 'SSOT-OLD',
        source: 'SSOT'
      });
      const metaRes = readCacheWithMeta<any[]>('st_aberturas_unidade', Array.isArray);
      expect(metaRes.status).toBe('FOUND');
      if (metaRes.status === 'FOUND') {
        const stale = isCacheStale(metaRes.data.meta, 60_000, Date.parse('2026-01-01T01:00:00.000Z'));
        expect(stale).toBe(true);
        expect(() =>
          assertDadosLocaisNaoSubstituemSSOT({
            key: 'st_aberturas_unidade',
            cacheStatus: 'FOUND',
            itemCount: 1,
            ssotDisponivel: true,
            operacao: 'LIBERAR_CUSTODIA',
            stale
          })
        ).toThrow(/CACHE_DESATUALIZADO_BLOQUEADO/);
      }

      // Erro de leitura no localStorage retorna STORAGE_READ_ERROR e bloqueia fail-closed
      const origWindow = (globalThis as any).window;
      const origLS = (globalThis as any).localStorage;
      try {
        (globalThis as any).window = {};
        (globalThis as any).localStorage = {
          getItem: () => {
            throw new Error('SecurityError: storage denied');
          },
          setItem: () => {
            throw new Error('QuotaExceededError');
          },
          removeItem: () => {},
          clear: () => {}
        };
        const readErr = readSafeStorage('st_receitas');
        expect(readErr.status).toBe('ERROR');
        if (readErr.status === 'ERROR') {
          expect(readErr.reason).toBe('STORAGE_READ_ERROR');
        }
        const writeErr = writeSafeStorage('st_receitas', []);
        expect(writeErr.ok).toBe(false);
      } finally {
        (globalThis as any).window = origWindow;
        (globalThis as any).localStorage = origLS;
      }

      // Divergência de sincronização no SyncService (hash divergente, SSOT indisponível e fila preservada na falha)
      const divHash = syncService.validateSyncWithSSOT({
        ssotAvailable: true,
        ssotHash: 'SSOT-HASH-A',
        localHash: 'SSOT-HASH-B'
      });
      expect(divHash.synchronized).toBe(false);
      expect(divHash.divergent).toBe(true);

      await syncService.enqueueOfflineItem('RECEITA', { id: 'offline_1', valor: 100 });
      syncService.setSimulatedOffline(true);
      await expect(syncService.triggerSync()).rejects.toThrow(/SYNC_OFFLINE_BLOCKED/);
      expect(syncService.getPendingQueueCount()).toBeGreaterThanOrEqual(1);

      syncService.setSimulatedOffline(false);
      await expect(
        syncService.triggerSync(undefined, undefined, async () => ({
          ok: false,
          error: 'SSOT rejeitou lote'
        }))
      ).rejects.toThrow(/SYNC_REMOTE_ERROR/);
      expect(syncService.getPendingQueueCount()).toBeGreaterThanOrEqual(1);
      expect(syncService.getStatus().hasSyncDivergence).toBe(true);
    });
  });

  describe('FRENTE 4 — Transporte M→M+1 Sem Regra Temporal Hardcoded', () => {
    it('4.1 Rejeita transporte quando origem não homologada e transporta 2026-09->2026-10, 2026-11->2026-12 e 2026-12->2027-01 quando homologada', () => {
      const abSetembro: AberturaFinanceiraUnidade = {
        id: 'ab_f03_2026_09',
        filialId: 'FILIAL_03',
        competencia: '2026-09',
        saldoInicial: 150,
        saldoInicialFisico: 50,
        saldoInicialBanco: 100,
        documentoRef: 'Certidão Setembro/2026'
      };
      const receitas: Receita[] = [
        {
          id: 'r_set',
          data: '2026-09-10',
          filialId: 'FILIAL_03',
          categoria: 'Dízimos',
          valor: 200,
          formaPagamento: 'Dinheiro',
          meioFinanceiro: 'CAIXA_FISICO',
          descricao: 'Dízimo Setembro'
        },
        {
          id: 'r_out',
          data: '2026-10-10',
          filialId: 'FILIAL_03',
          categoria: 'Ofertas',
          valor: 300,
          formaPagamento: 'PIX',
          meioFinanceiro: 'CONTA_BANCARIA',
          descricao: 'Oferta Outubro'
        },
        {
          id: 'r_dez',
          data: '2026-12-15',
          filialId: 'FILIAL_03',
          categoria: 'Dízimos',
          valor: 400,
          formaPagamento: 'PIX',
          meioFinanceiro: 'CONTA_BANCARIA',
          descricao: 'Dízimo Dezembro'
        }
      ];
      const despesas: Despesa[] = [
        {
          id: 'd_set',
          data: '2026-09-12',
          filialId: 'FILIAL_03',
          categoria: 'Manutenção',
          valor: 30,
          formaPagamento: 'Dinheiro',
          meioFinanceiro: 'CAIXA_FISICO',
          status: 'Efetivado',
          descricao: 'Despesa Setembro'
        },
        {
          id: 'd_nov',
          data: '2026-11-20',
          filialId: 'FILIAL_03',
          categoria: 'Água e Luz',
          valor: 80,
          formaPagamento: 'PIX',
          meioFinanceiro: 'CONTA_BANCARIA',
          status: 'Efetivado',
          descricao: 'Despesa Novembro'
        }
      ];

      // Sem homologação de 2026-09 -> 2026-10 BLOQUEADO (mesmo antes de 2026-11)
      const outBloq = calcularPosicaoFinanceiraSegregada({
        filialId: 'FILIAL_03',
        mesReferencia: '2026-10',
        receitas,
        despesas,
        aberturas: [abSetembro],
        prestacoes: [{ id: 'pr_set', filialId: 'FILIAL_03', mesReferencia: '2026-09', status: 'Em análise' }]
      });
      expect(outBloq.bloqueioAbertura).toBe(true);
      expect(outBloq.motivoBloqueio).toBe('COMPETENCIA_ORIGEM_NAO_HOMOLOGADA');

      // Com cadeia homologada 2026-09 -> 2026-10 -> 2026-11 -> 2026-12 -> 2027-01
      const prestacoesHomologadas: PrestacaoContas[] = [
        { id: 'pr_09', filialId: 'FILIAL_03', mesReferencia: '2026-09', status: 'Homologada' },
        { id: 'pr_10', filialId: 'FILIAL_03', mesReferencia: '2026-10', status: 'Aprovado' },
        { id: 'pr_11', filialId: 'FILIAL_03', mesReferencia: '2026-11', status: 'Homologada' }
      ];

      // 2026-09 -> 2026-10 (Físico: 50+200-30=220; Banco: 100)
      const posOut = calcularPosicaoFinanceiraSegregada({
        filialId: 'FILIAL_03',
        mesReferencia: '2026-10',
        receitas,
        despesas,
        aberturas: [abSetembro],
        prestacoes: prestacoesHomologadas
      });
      expect(posOut.bloqueioAbertura).toBe(false);
      expect(posOut.saldoInicialFisico).toBe(220);
      expect(posOut.saldoInicialBanco).toBe(100);
      expect(posOut.origemSaldoInicial).toBe('Transporte 2026-09');
      // Fim de 2026-10: Físico=220, Banco=100+300=400

      // 2026-11 -> 2026-12 (Fim 2026-11: Físico=220, Banco=400-80=320)
      const posDez = calcularPosicaoFinanceiraSegregada({
        filialId: 'FILIAL_03',
        mesReferencia: '2026-12',
        receitas,
        despesas,
        aberturas: [abSetembro],
        prestacoes: prestacoesHomologadas
      });
      expect(posDez.bloqueioAbertura).toBe(false);
      expect(posDez.saldoInicialFisico).toBe(220);
      expect(posDez.saldoInicialBanco).toBe(320);
      expect(posDez.origemSaldoInicial).toBe('Transporte 2026-11');

      // 2026-12 -> 2027-01 bloqueado enquanto 2026-12 estiver aberta
      const posJanBloq = calcularPosicaoFinanceiraSegregada({
        filialId: 'FILIAL_03',
        mesReferencia: '2027-01',
        receitas,
        despesas,
        aberturas: [abSetembro],
        prestacoes: prestacoesHomologadas
      });
      expect(posJanBloq.bloqueioAbertura).toBe(true);

      // Com 2026-12 encerrada (closedMonths), transporta exatamente para 2027-01 (Físico=220, Banco=320+400=720)
      const posJanOk = calcularPosicaoFinanceiraSegregada({
        filialId: 'FILIAL_03',
        mesReferencia: '2027-01',
        receitas,
        despesas,
        aberturas: [abSetembro],
        prestacoes: prestacoesHomologadas,
        closedMonths: ['FILIAL_03:2026-12']
      });
      expect(posJanOk.bloqueioAbertura).toBe(false);
      expect(posJanOk.saldoInicialFisico).toBe(220);
      expect(posJanOk.saldoInicialBanco).toBe(720);
      expect(posJanOk.origemSaldoInicial).toBe('Transporte 2026-12');
    });
  });

  describe('FRENTE 5 — Retificação L1/E1/L2 Validada em Armazenamento Persistido, Releitura e Consolidação', () => {
    it('5.1 Persiste L1(RETIFICADO), E1(ESTORNO -100) e L2(RETIFICADORA 80 Banco), confirma releitura e bloqueia pós-homologação', async () => {
      const f10Tes = getUser('u_aline_f10');
      const f10Dir = getUser('u_olhos_f10');
      const sedeTes = getUser('u_sede_tes');

      await databaseService.addReceita(
        {
          data: '2026-11-02',
          filialId: 'FILIAL_10',
          categoria: 'Dízimos',
          valor: 300,
          formaPagamento: 'PIX',
          meioFinanceiro: 'CONTA_BANCARIA',
          descricao: 'Dízimo PIX para cobertura'
        },
        sedeTes
      );

      // L1: R$ 100 em Caixa Físico
      const l1 = await databaseService.addDespesa(
        {
          data: '2026-11-05',
          filialId: 'FILIAL_10',
          categoria: 'Manutenção',
          valor: 100,
          formaPagamento: 'Dinheiro',
          meioFinanceiro: 'CAIXA_FISICO',
          status: 'Efetivado',
          descricao: 'L1 Original Caixa'
        },
        f10Tes
      );

      // Retificação L1 -> E1 (-100 ESTORNO) -> L2 (80 Banco)
      const { original, estorno, substituta } = await databaseService.retificarDespesa(
        l1.id,
        'Troca de valor e custódia para PIX R$ 80,00',
        f10Tes.name,
        {
          valor: 80,
          formaPagamento: 'PIX',
          meioFinanceiro: 'CONTA_BANCARIA',
          status: 'Efetivado',
          descricao: 'L2 Retificadora Banco'
        },
        sedeTes
      );

      // Releitura direta do armazenamento persistido (st_despesas, st_auditoria_logs e LocalPersistenceProvider)
      const rawDespesasRes = readSafeStorage<Despesa[]>('st_despesas', Array.isArray);
      expect(rawDespesasRes.status).toBe('FOUND');
      const despesasPersistidas = rawDespesasRes.status === 'FOUND' ? rawDespesasRes.data : [];
      const despesasProvider = await getPersistenceProvider().getDespesas();
      expect(despesasPersistidas.length).toBe(despesasProvider.length);

      const l1Persistido = despesasPersistidas.find(d => d.id === original.id);
      const e1Persistido = despesasPersistidas.find(d => d.id === estorno.id);
      const l2Persistido = despesasPersistidas.find(d => d.id === substituta!.id);

      expect(l1Persistido?.statusContabil).toBe('RETIFICADO');
      expect(l1Persistido?.cancelado).toBe(true);
      expect(e1Persistido?.statusContabil).toBe('ESTORNO');
      expect(e1Persistido?.valor).toBe(-100);
      expect(e1Persistido?.cancelado).toBe(true);
      expect(e1Persistido?.registroOriginalId).toBe(original.id);
      expect(l2Persistido?.statusContabil).toBe('RETIFICADORA');
      expect(l2Persistido?.valor).toBe(80);
      expect(l2Persistido?.meioFinanceiro).toBe('CONTA_BANCARIA');
      expect(l2Persistido?.cancelado).toBe(false);

      const logsRes = readSafeStorage<AuditoriaLog[]>('st_auditoria_logs', Array.isArray);
      expect(logsRes.status).toBe('FOUND');
      const logsPersistidos = logsRes.status === 'FOUND' ? logsRes.data : [];
      expect(logsPersistidos.some(l => l.acao.includes(estorno.id) && l.acao.includes(substituta!.id))).toBe(true);

      // Consolidação sobre os registros relidos do armazenamento
      const aberturasPersistidas = await databaseService.getAberturas();
      const receitasPersistidas = await databaseService.getReceitas();
      const pos = calcularPosicaoFinanceiraSegregada({
        filialId: 'FILIAL_10',
        mesReferencia: '2026-11',
        receitas: receitasPersistidas,
        despesas: despesasProvider,
        aberturas: aberturasPersistidas
      });

      // Caixa Físico sem débito fictício (mantém 57.30 intacto); Banco debitado em R$ 80,00 (300 - 80 = 220)
      expect(pos.saidasFisico).toBe(0);
      expect(pos.saidasBanco).toBe(80);
      expect(pos.totalSaidas).toBe(80);
      expect(pos.saldoAtualFisico).toBe(57.3);
      expect(pos.saldoAtualBanco).toBe(220);
      expect(pos.saldoTotalDisponivel).toBe(277.3);
      expect(pos.saldoInicialTotal + pos.totalEntradasAtivas - pos.totalSaidas).toBe(pos.saldoTotalDisponivel);

      // Fechamento e homologação bloqueiam retificação posterior sem alterar armazenamento
      const { prestacao } = await databaseService.submeterPrestacaoComFechamento({
        filialId: 'FILIAL_10',
        mesReferencia: '2026-11',
        enviadoPor: f10Tes.name,
        submitterUser: f10Tes
      });
      await databaseService.darCienciaDirigente(prestacao.id, f10Dir);
      await databaseService.homologarPrestacaoSede(prestacao.id, sedeTes);

      const countAntes = (await databaseService.getDespesas()).length;
      await expect(
        databaseService.retificarDespesa(
          l2Persistido!.id,
          'Tentativa pós-homologação',
          sedeTes.name,
          { valor: 10 },
          sedeTes
        )
      ).rejects.toThrow(/encerrada\/homologada/i);
      expect((await databaseService.getDespesas()).length).toBe(countAntes);
    });
  });
});
