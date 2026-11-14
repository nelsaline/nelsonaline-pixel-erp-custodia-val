import { describe, it, expect, beforeEach, beforeAll, afterAll } from 'vitest';
import http from 'http';
import {
  calcularPosicaoFinanceiraSegregada,
  validarDisponibilidadeCustodia,
  validarTransferenciaCustodia,
  validarCertificadoAbertura,
  validarAutorizacaoIsencaoRepasse,
  gerarAberturaTransporteMensal
} from '../utils/financeiroSegregado';
import {
  readSafeStorage,
  getStoredStrict,
  setStoredStrict,
  rawStorageSet,
  resetSafeMemoryStorage
} from '../utils/safeStorage';
import { databaseService, resetLocalStoreForTests } from '../lib/databaseService';
import { getPersistenceProvider } from '../lib/persistenceProvider';
import { listUsers } from '../mockData';
import { AberturaFinanceiraUnidade, Despesa, User } from '../types';
import app, { setSupabaseAdmin } from '../../server';

const getUser = (id: string): User => {
  const u = listUsers.find(x => x.id === id);
  if (!u) throw new Error(`Usuário ${id} não encontrado.`);
  return u;
};

let server: http.Server;
let baseUrl: string;

describe('HYDROGEN — Fechamento das Lacunas do Motor de Custódia e Repasse', () => {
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
    resetLocalStoreForTests();
    resetSafeMemoryStorage();
  });

  describe('FRENTE A — Certificado Ausente e Fail-Closed Ponta a Ponta', () => {
    it('A1. Bloqueia certificado com saldo agregado zero sem composição explícita e certificado pendente/divergente', () => {
      const zeroAgregado: AberturaFinanceiraUnidade = {
        id: 'ab_zero',
        filialId: 'FILIAL_03',
        competencia: '2026-11',
        saldoInicial: 0,
        documentoRef: 'Ata 01/2026'
      };
      const resZero = validarCertificadoAbertura(zeroAgregado);
      expect(resZero.valido).toBe(false);
      expect(resZero.motivoBloqueio).toBe('COMPOSICAO_CAIXA_BANCO_AUSENTE');

      const divergente: AberturaFinanceiraUnidade = {
        id: 'ab_div',
        filialId: 'FILIAL_03',
        competencia: '2026-11',
        saldoInicial: 150,
        saldoInicialFisico: 100,
        saldoInicialBanco: 20,
        documentoRef: 'Ata 02/2026'
      };
      const resDiv = validarCertificadoAbertura(divergente);
      expect(resDiv.valido).toBe(false);
      expect(resDiv.motivoBloqueio).toBe('DIVERGENCIA_COMPOSICAO_CERTIFICADO');

      const pendente: AberturaFinanceiraUnidade = {
        id: 'ab_pend',
        filialId: 'FILIAL_03',
        competencia: '2026-11',
        saldoInicial: 100,
        saldoInicialFisico: 100,
        saldoInicialBanco: 0,
        documentoRef: 'PENDENTE HOMOLOGACAO'
      };
      const resPend = validarCertificadoAbertura(pendente);
      expect(resPend.valido).toBe(false);
      expect(resPend.motivoBloqueio).toBe('CERTIFICADO_SEM_HOMOLOGACAO_FORMAL');
    });

    it('A2. Propaga bloqueio de certificado ausente em todas as operações dependentes (custódia, despesa, transferência, fechamento, homologação, M→M+1 e certificados)', async () => {
      const posBloqueada = calcularPosicaoFinanceiraSegregada({
        filialId: 'FILIAL_03',
        mesReferencia: '2026-11',
        receitas: [
          {
            id: 'rec_1',
            filialId: 'FILIAL_03',
            data: '2026-11-05',
            categoria: 'Dízimos',
            valor: 500,
            formaPagamento: 'Dinheiro',
            meioFinanceiro: 'CAIXA_FISICO',
            descricao: 'Entrada sem abertura certificada'
          }
        ],
        despesas: [],
        aberturas: []
      });

      expect(posBloqueada.bloqueioAbertura).toBe(true);
      expect(posBloqueada.motivoBloqueio).toBe('CERTIFICADO_AUSENTE');

      const checkPag = validarDisponibilidadeCustodia('Dinheiro', 50, posBloqueada, 'CAIXA_FISICO');
      expect(checkPag.permitido).toBe(false);
      expect(checkPag.mensagem).toContain('Fail-Closed');

      const checkTransf = validarTransferenciaCustodia({
        origem: 'CAIXA_FISICO',
        destino: 'CONTA_BANCARIA',
        valor: 50,
        posicao: posBloqueada
      });
      expect(checkTransf.permitido).toBe(false);

      expect(gerarAberturaTransporteMensal(posBloqueada, 'Tesoureiro Sede')).toBeNull();

      await expect(
        databaseService.addDespesa({
          data: '2026-11-10',
          filialId: 'FILIAL_03',
          categoria: 'Água e Luz',
          valor: 50,
          formaPagamento: 'Dinheiro',
          meioFinanceiro: 'CAIXA_FISICO',
          descricao: 'Despesa sem certificado de abertura'
        })
      ).rejects.toThrow(/sem certificado de abertura válido/i);

      await expect(
        databaseService.addTransferenciaCustodia({
          data: '2026-11-10',
          filialId: 'FILIAL_03',
          origem: 'CAIXA_FISICO',
          destino: 'CONTA_BANCARIA',
          valor: 50,
          descricao: 'Transferência sem certificado'
        })
      ).rejects.toThrow(/sem certificado de abertura válido/i);

      await databaseService.saveAbertura({
        id: 'ab_f03_pendente',
        filialId: 'FILIAL_03',
        competencia: '2026-11',
        saldoInicial: 0,
        documentoRef: ''
      });
      const certificados = await databaseService.getSaldosIniciaisCertificados();
      expect(certificados.some(c => c.filialId === 'FILIAL_03')).toBe(false);
    });
  });

  describe('FRENTE B — safeStorage e Integridade da SSOT', () => {
    it('B1. Distingue MISSING de lista vazia [] e de JSON corrompido (sem mascarar erro com seed)', () => {
      expect(readSafeStorage('st_aberturas_unidade').status).toBe('MISSING');

      setStoredStrict('st_aberturas_unidade', []);
      const emptyFound = readSafeStorage<AberturaFinanceiraUnidade[]>('st_aberturas_unidade');
      expect(emptyFound.status).toBe('FOUND');
      if (emptyFound.status === 'FOUND') {
        expect(emptyFound.data).toEqual([]);
      }

      rawStorageSet('st_aberturas_unidade', '{CORROMPIDO');
      const errRes = readSafeStorage('st_aberturas_unidade');
      expect(errRes.status).toBe('ERROR');
      if (errRes.status === 'ERROR') {
        expect(errRes.reason).toBe('CORRUPTED_JSON');
      }

      expect(() =>
        getStoredStrict('st_aberturas_unidade', {
          labFallback: [{ id: 'mock' }],
          isCriticalFinancial: true,
          isProduction: false
        })
      ).toThrow(/SAFE_STORAGE_INTEGRITY_ERROR/);
    });

    it('B2. Em ambiente de produção, dado financeiro ausente não injeta fixture mock e aciona fail-closed', () => {
      const aberturasProd = getStoredStrict<AberturaFinanceiraUnidade[]>('st_aberturas_unidade', {
        labFallback: [
          {
            id: 'mock_f10',
            filialId: 'FILIAL_10',
            competencia: '2026-11',
            saldoInicialFisico: 57.3,
            saldoInicialBanco: 0,
            documentoRef: 'Seed'
          }
        ],
        isCriticalFinancial: true,
        isProduction: true
      });
      expect(aberturasProd).toEqual([]);

      const posProd = calcularPosicaoFinanceiraSegregada({
        filialId: 'FILIAL_10',
        mesReferencia: '2026-11',
        receitas: [],
        despesas: [],
        aberturas: aberturasProd
      });
      expect(posProd.bloqueioAbertura).toBe(true);
      expect(posProd.saldoInicialFisico).toBe(0);
    });

    it('B3. Falha de escrita e JSON corrompido no LocalPersistenceProvider propagam erro explícito', async () => {
      rawStorageSet('st_receitas', '{invalid-json');
      const provider = getPersistenceProvider();
      await expect(provider.getReceitas()).rejects.toThrow(/SAFE_STORAGE_INTEGRITY_ERROR/);

      resetSafeMemoryStorage();
      const origWindow = (globalThis as any).window;
      const origLocalStorage = (globalThis as any).localStorage;
      try {
        (globalThis as any).window = {};
        (globalThis as any).localStorage = {
          getItem: () => null,
          setItem: () => {
            throw new Error('QuotaExceededError');
          },
          removeItem: () => {},
          clear: () => {}
        };
        expect(() => setStoredStrict('st_receitas', [])).toThrow(/SAFE_STORAGE_WRITE_ERROR/);
      } finally {
        (globalThis as any).window = origWindow;
        (globalThis as any).localStorage = origLocalStorage;
      }
    });
  });

  describe('FRENTE C — Retificação L1/E1/L2 Ponta a Ponta e Invariantes', () => {
    it('C1. Ciclo completo L1(R$100 Caixa) -> E1(estorno) -> L2(R$80 Banco) até homologação e transporte M→M+1', async () => {
      const f10Tes = getUser('u_aline_f10');
      const f10Dir = getUser('u_olhos_f10');
      const sedeTes = getUser('u_sede_tes');

      await databaseService.addReceita({
        data: '2026-11-02',
        filialId: 'FILIAL_10',
        categoria: 'Dízimos',
        valor: 200,
        formaPagamento: 'Dinheiro',
        meioFinanceiro: 'CAIXA_FISICO',
        descricao: 'Dízimo Dinheiro'
      });
      await databaseService.addReceita({
        data: '2026-11-03',
        filialId: 'FILIAL_10',
        categoria: 'Dízimos',
        valor: 200,
        formaPagamento: 'PIX',
        meioFinanceiro: 'CONTA_BANCARIA',
        descricao: 'Dízimo PIX'
      });

      const l1 = await databaseService.addDespesa({
        data: '2026-11-05',
        filialId: 'FILIAL_10',
        categoria: 'Manutenção',
        valor: 100,
        formaPagamento: 'Dinheiro Físico',
        meioFinanceiro: 'CAIXA_FISICO',
        descricao: 'L1 Original Caixa'
      });

      const { original: e1, substituta: l2 } = await databaseService.retificarDespesa(
        l1.id,
        'Pagamento real foi R$ 80,00 via PIX',
        f10Tes.name,
        {
          valor: 80,
          formaPagamento: 'PIX',
          descricao: 'L2 Retificadora PIX'
        },
        sedeTes
      );

      expect(e1.cancelado).toBe(true);
      expect(e1.statusContabil).toBe('RETIFICADO');
      expect(l2?.meioFinanceiro).toBe('CONTA_BANCARIA');
      expect(l2?.valor).toBe(80);

      const orphanEstorno: Despesa = {
        id: 'des_estorno_orfao',
        data: '2026-11-06',
        filialId: 'FILIAL_10',
        categoria: 'Manutenção',
        valor: -100,
        formaPagamento: 'Dinheiro',
        meioFinanceiro: 'CAIXA_FISICO',
        status: 'Efetivado',
        statusContabil: 'ESTORNO',
        descricao: 'E1 compensatório explícito'
      };

      const posNov = calcularPosicaoFinanceiraSegregada({
        filialId: 'FILIAL_10',
        mesReferencia: '2026-11',
        receitas: await databaseService.getReceitas(),
        despesas: [...(await databaseService.getDespesas()), orphanEstorno],
        aberturas: await databaseService.getAberturas()
      });

      expect(posNov.saidasFisico).toBe(0);
      expect(posNov.saidasBanco).toBe(80);
      expect(posNov.totalSaidas).toBe(80);
      expect(posNov.saldoAtualFisico).toBe(257.3);
      expect(posNov.saldoAtualBanco).toBe(120);
      expect(posNov.baseCalculoRepasse).toBe(400);
      expect(posNov.repasseDevidoBruto).toBe(120);

      const { prestacao } = await databaseService.submeterPrestacaoComFechamento({
        filialId: 'FILIAL_10',
        mesReferencia: '2026-11',
        enviadoPor: f10Tes.name,
        submitterUser: f10Tes
      });
      await databaseService.darCienciaDirigente(prestacao.id, f10Dir);
      const homologada = await databaseService.homologarPrestacaoSede(prestacao.id, sedeTes);
      expect(homologada?.snapshotFinanceiro?.saldoAtualFisico).toBe(257.3);
      expect(homologada?.snapshotFinanceiro?.saldoAtualBanco).toBe(120);

      const aberturasApos = await databaseService.getAberturas();
      const aberturaDez = aberturasApos.find(a => a.filialId === 'FILIAL_10' && a.competencia === '2026-12');
      expect(aberturaDez?.saldoInicialFisico).toBe(257.3);
      expect(aberturaDez?.saldoInicialBanco).toBe(120);

      await expect(
        databaseService.retificarDespesa(l2!.id, 'Tentativa em mês fechado', sedeTes.name, { valor: 50 }, sedeTes)
      ).rejects.toThrow(/encerrada\/homologada/i);
    });
  });

  describe('FRENTE D — Isenção de Repasse e Governança Institucional', () => {
    it('D1. Bloqueia isenção sem documentoRefIsencao ou sem alçada Sede e grava trilha de auditoria', async () => {
      const sedeTes = getUser('u_sede_tes');
      const f10Tes = getUser('u_aline_f10');

      const checkFilial = validarAutorizacaoIsencaoRepasse(
        {
          isIsentaRepasse: true,
          isencaoAutorizadaPor: f10Tes.name,
          isencaoAutorizadaPorRole: f10Tes.role,
          motivoIsencao: 'Tentativa local sem Sede',
          documentoRefIsencao: 'Ata 99/2026'
        },
        f10Tes
      );
      expect(checkFilial.autorizada).toBe(false);

      const recManipulada = await databaseService.addReceita(
        {
          data: '2026-11-10',
          filialId: 'FILIAL_10',
          categoria: 'Vendas / Cantina',
          valor: 1000,
          formaPagamento: 'PIX',
          meioFinanceiro: 'CONTA_BANCARIA',
          descricao: 'Cantina sem autorização formal',
          isIsentaRepasse: true,
          isencaoAutorizadaPor: 'Alguém',
          motivoIsencao: 'Motivo sem ata'
        },
        sedeTes
      );
      expect(recManipulada.isIsentaRepasse).toBe(false);
      expect(recManipulada.documentoRefIsencao).toBeUndefined();

      const posCantina = calcularPosicaoFinanceiraSegregada({
        filialId: 'FILIAL_10',
        mesReferencia: '2026-11',
        receitas: [recManipulada],
        despesas: [],
        aberturas: await databaseService.getAberturas()
      });
      expect(posCantina.baseCalculoRepasse).toBe(1000);
      expect(posCantina.repasseDevidoBruto).toBe(300);

      const recAutorizada = await databaseService.addReceita(
        {
          data: '2026-11-11',
          filialId: 'FILIAL_10',
          categoria: 'Vendas / Cantina',
          valor: 500,
          formaPagamento: 'PIX',
          meioFinanceiro: 'CONTA_BANCARIA',
          descricao: 'Cantina pró-construção autorizada',
          isIsentaRepasse: true,
          isencaoAutorizadaPor: sedeTes.name,
          motivoIsencao: 'Resolução Diretoria para arrecadação pró-templo',
          documentoRefIsencao: 'Resolução SEDE nº 14/2026'
        },
        sedeTes
      );
      expect(recAutorizada.isIsentaRepasse).toBe(true);
      expect(recAutorizada.isencaoAutorizadaPorUid).toBe(sedeTes.id);
      expect(recAutorizada.isencaoAutorizadaPorRole).toBe(sedeTes.role);

      const logs = await databaseService.getAuditoriaLogs();
      expect(logs.some(l => l.acao.includes('[BLOQUEIO ISENÇÃO REPASSE]'))).toBe(true);
      expect(logs.some(l => l.acao.includes('[ISENÇÃO REPASSE AUTORIZADA]'))).toBe(true);
    });

    it('D2. Backend /api/lancamentos/receita remove flag sem documentoRefIsencao e aceita com governança completa', async () => {
      const sedeRow = {
        id: 'u_sede_tes',
        uid: 'u_sede_tes',
        email: 'adbrasparaibatesourariasede@gmail.com',
        nome: 'Tesouraria Sede AD Brás PB',
        perfil: 'TESOUREIRO',
        igreja_id: 'SEDE',
        ativo: true
      };
      const mockClient: any = {
        auth: {
          getUser: async (token: string) => {
            if (token === 'tok-sede') {
              return { data: { user: { id: 'u_sede_tes', email: 'adbrasparaibatesourariasede@gmail.com' } }, error: null };
            }
            return { data: { user: null }, error: { message: 'invalid' } };
          }
        },
        from: (_table: string) => ({
          select: () => ({
            or: () => Promise.resolve({ data: [sedeRow], error: null }),
            eq: () => Promise.resolve({ data: [sedeRow], error: null }),
            then: (resolve: any) => resolve({ data: [sedeRow], error: null })
          }),
          insert: async () => ({ error: null })
        })
      };
      setSupabaseAdmin(mockClient);

      const resSemDoc = await fetch(`${baseUrl}/api/lancamentos/receita`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer tok-sede'
        },
        body: JSON.stringify({
          receita: {
            filialId: 'FILIAL_10',
            data: '2026-11-11',
            valor: 250,
            categoria: 'Outras Entradas',
            isIsentaRepasse: true,
            isencaoAutorizadaPor: 'Tesouraria Sede',
            motivoIsencao: 'Tentativa sem documento'
          }
        })
      });
      expect(resSemDoc.status).toBe(200);
      const bodySemDoc = await resSemDoc.json();
      expect(bodySemDoc.receita.isIsentaRepasse).toBe(false);
      expect(bodySemDoc.receita.documentoRefIsencao).toBeUndefined();

      const resComDoc = await fetch(`${baseUrl}/api/lancamentos/receita`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer tok-sede'
        },
        body: JSON.stringify({
          receita: {
            filialId: 'FILIAL_10',
            data: '2026-11-11',
            valor: 250,
            categoria: 'Outras Entradas',
            isIsentaRepasse: true,
            isencaoAutorizadaPor: 'Tesouraria Sede AD Brás PB',
            motivoIsencao: 'Convênio assistencial homologado',
            documentoRefIsencao: 'Ata nº 2026/11'
          }
        })
      });
      expect(resComDoc.status).toBe(200);
      const bodyComDoc = await resComDoc.json();
      expect(bodyComDoc.receita.isIsentaRepasse).toBe(true);
      expect(bodyComDoc.receita.isencaoAutorizadaPorUid).toBe('u_sede_tes');
      expect(bodyComDoc.receita.documentoRefIsencao).toBe('Ata nº 2026/11');
    });
  });
});
