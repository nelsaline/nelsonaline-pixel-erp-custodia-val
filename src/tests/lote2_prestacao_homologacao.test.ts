import { describe, it, expect, beforeEach } from 'vitest';
import { databaseService, resetLocalStoreForTests } from '../lib/databaseService';
import { listUsers } from '../mockData';
import { isCompetenciaFechada, calcularPosicaoFinanceiraSegregada } from '../utils/financeiroSegregado';
import { User } from '../types';

const getUser = (id: string): User => {
  const found = listUsers.find(u => u.id === id);
  if (!found) throw new Error(`Usuário ${id} não encontrado no seed.`);
  return found;
};

describe('LOTE 2 — Prestação de Contas, Ciência Obrigatória, Homologação Exclusiva e Snapshot Determinístico', () => {
  beforeEach(() => {
    resetLocalStoreForTests();
  });

  it('1. Bloqueia homologação pela Sede enquanto não houver ciência prévia obrigatória do Dirigente Local', async () => {
    const f10Tes = getUser('u_aline_f10');
    const sedeTes = getUser('u_sede_tes');

    await databaseService.addReceita({
      data: '2026-11-10',
      filialId: 'FILIAL_10',
      categoria: 'Dízimos',
      valor: 400,
      formaPagamento: 'PIX',
      meioFinanceiro: 'CONTA_BANCARIA',
      descricao: 'Dízimo 10/11',
      cancelado: false
    });

    const { prestacao: pr } = await databaseService.submeterPrestacaoComFechamento({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-11',
      enviadoPor: f10Tes.name,
      submitterUser: f10Tes,
      observacoes: 'Submissão 2026-11 sem ciência ainda'
    });

    expect(pr.vistoDirigenteLocal).toBe(false);
    expect(pr.hashIntegridade).toMatch(/^SSOT-/);
    expect(pr.snapshotFinanceiro).toBeDefined();
    expect(isCompetenciaFechada('2026-11', 'FILIAL_10', [], [pr])).toBe(false);

    await expect(
      databaseService.homologarPrestacaoSede(pr.id, sedeTes, 'Tentativa sem ciência')
    ).rejects.toThrow(/ciência.*Dirigente Local/i);
  });

  it('2. Apenas o Dirigente Local da mesma congregação pode conceder ciência (bloqueia outro dirigente, tesoureiro e submissor)', async () => {
    const f10Tes = getUser('u_aline_f10');
    const f10Dir = getUser('u_olhos_f10');
    const outraFilialDir: User = {
      id: 'u_dir_f02',
      name: 'Dirigente Filial 02',
      email: 'dir.f02@adbras.org.br',
      role: 'DIRIGENTE_LOCAL',
      filialId: 'FILIAL_02',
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

    const { prestacao: pr } = await databaseService.submeterPrestacaoComFechamento({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-11',
      enviadoPor: f10Tes.name,
      submitterUser: f10Tes
    });

    await expect(databaseService.darCienciaDirigente(pr.id, f10Tes)).rejects.toThrow(/Dirigente Local/i);
    await expect(databaseService.darCienciaDirigente(pr.id, pastorSede)).rejects.toThrow(/Dirigente Local/i);
    await expect(databaseService.darCienciaDirigente(pr.id, outraFilialDir)).rejects.toThrow(/própria congregação/i);

    const comCiencia = await databaseService.darCienciaDirigente(pr.id, f10Dir, 'Conferido na congregação.');
    expect(comCiencia.vistoDirigenteLocal).toBe(true);
    expect(comCiencia.vistoPorUid).toBe(f10Dir.id);
    expect(comCiencia.governancaDirigente?.cienciaStatus).toBe('Ciência Concedida');
    expect(comCiencia.governancaDirigente?.dirigenteUid).toBe(f10Dir.id);
  });

  it('3. Homologação exclusiva da Tesouraria da Sede (TESOUREIRO e SEGUNDO_TESOUREIRO SEDE) fecha competência, grava hash e transporta M+1', async () => {
    const f10Tes2 = getUser('u_f10_tes2');
    const f10Dir = getUser('u_olhos_f10');
    const sedeTes2 = getUser('u_sede_tes2');

    await databaseService.addReceita({
      data: '2026-11-12',
      filialId: 'FILIAL_10',
      categoria: 'Dízimos',
      valor: 500,
      formaPagamento: 'PIX',
      meioFinanceiro: 'CONTA_BANCARIA',
      descricao: 'Dízimo 12/11',
      cancelado: false
    });
    await databaseService.addDespesa({
      data: '2026-11-15',
      filialId: 'FILIAL_10',
      categoria: 'Energia Elétrica',
      fornecedor: 'Energisa PB',
      descricao: 'Fatura Novembro',
      valor: 100,
      formaPagamento: 'PIX',
      meioFinanceiro: 'CONTA_BANCARIA',
      status: 'Efetivado',
      cancelado: false
    });

    const { prestacao: pr } = await databaseService.submeterPrestacaoComFechamento({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-11',
      enviadoPor: f10Tes2.name,
      submitterUser: f10Tes2
    });
    await databaseService.darCienciaDirigente(pr.id, f10Dir);

    // 2º Tesoureiro da Sede (substituto autorizado) homologa normalmente
    const homologada = await databaseService.homologarPrestacaoSede(pr.id, sedeTes2, 'Homologado pelo 2º Tesoureiro Sede');
    expect(homologada).not.toBeNull();
    expect(homologada?.status).toBe('Aprovado');
    expect(homologada?.analisadoPorUid).toBe(sedeTes2.id);
    expect(homologada?.hashIntegridade).toMatch(/^SSOT-[0-9A-F]{8,}$/);
    expect(homologada?.fechadoEm).toBeTruthy();
    expect(homologada?.snapshotFinanceiro?.saldoAtualFisico).toBe(57.3);
    expect(homologada?.snapshotFinanceiro?.saldoAtualBanco).toBe(400);

    // Competência 2026-11 encerrada em closedMonths e prestações
    const closed = await databaseService.getPeriodosEncerrados('FILIAL_10');
    expect(closed).toContain('FILIAL_10:2026-11');
    const prestacoesAll = await databaseService.getPrestacoes();
    expect(isCompetenciaFechada('2026-11', 'FILIAL_10', closed, prestacoesAll)).toBe(true);

    // Abertura certificada de 2026-12 criada com referência ao hash
    const aberturas = await databaseService.getAberturas();
    const aberturaDez = aberturas.find(a => a.filialId === 'FILIAL_10' && a.competencia === '2026-12');
    expect(aberturaDez).toBeDefined();
    expect(aberturaDez?.saldoInicialFisico).toBe(57.3);
    expect(aberturaDez?.saldoInicialBanco).toBe(400);
    expect(aberturaDez?.documentoRef).toContain(homologada!.hashIntegridade!);

    // Posição de 2026-12 parte exatamente do transporte homologado
    const posDez = calcularPosicaoFinanceiraSegregada({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-12',
      receitas: await databaseService.getReceitas(),
      despesas: await databaseService.getDespesas(),
      aberturas,
      prestacoes: prestacoesAll
    });
    expect(posDez.saldoInicialFisico).toBe(57.3);
    expect(posDez.saldoInicialBanco).toBe(400);
  });

  it('4. Bloqueia homologação por perfis sem alçada Sede (ADMIN, PASTOR, DIRIGENTE, TESOUREIRO/2ºTES de Filial) e bloqueia auto-homologação', async () => {
    const admin = getUser('u_nelson');
    const pastor: User = {
      id: 'u_pastor_sede',
      name: 'Pastor Presidente Sede',
      email: 'pastor.sede@adbras.org.br',
      role: 'PASTOR',
      filialId: 'SEDE',
      ativo: true
    };
    const f10Dir = getUser('u_olhos_f10');
    const f10Tes = getUser('u_aline_f10');
    const f10Tes2 = getUser('u_f10_tes2');
    const sedeTes = getUser('u_sede_tes');

    const { prestacao: pr } = await databaseService.submeterPrestacaoComFechamento({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-11',
      enviadoPor: f10Tes.name,
      submitterUser: f10Tes
    });
    await databaseService.darCienciaDirigente(pr.id, f10Dir);

    await expect(databaseService.homologarPrestacaoSede(pr.id, admin)).rejects.toThrow(/Tesouraria da Sede/i);
    await expect(databaseService.homologarPrestacaoSede(pr.id, pastor)).rejects.toThrow(/Tesouraria da Sede/i);
    await expect(databaseService.homologarPrestacaoSede(pr.id, f10Dir)).rejects.toThrow(/Tesouraria da Sede/i);
    await expect(databaseService.homologarPrestacaoSede(pr.id, f10Tes)).rejects.toThrow(/Tesouraria da Sede/i);
    await expect(databaseService.homologarPrestacaoSede(pr.id, f10Tes2)).rejects.toThrow(/Tesouraria da Sede/i);

    // Submissor da própria Sede também não pode auto-homologar sua própria prestação
    const { prestacao: prSede } = await databaseService.submeterPrestacaoComFechamento({
      filialId: 'SEDE',
      mesReferencia: '2026-11',
      enviadoPor: sedeTes.name,
      submitterUser: sedeTes
    });
    const sedeDir: User = {
      id: 'u_sede_dir',
      name: 'Dirigente Sede',
      email: 'dir.sede@adbras.org.br',
      role: 'DIRIGENTE_LOCAL',
      filialId: 'SEDE',
      ativo: true
    };
    await databaseService.darCienciaDirigente(prSede.id, sedeDir);

    await expect(
      databaseService.homologarPrestacaoSede(prSede.id, sedeTes)
    ).rejects.toThrow(/Segregação de funções/i);

    // Substituto autorizado (2º Tesoureiro Sede) pode homologar prestação submetida pelo 1º Tesoureiro
    const sedeTes2 = getUser('u_sede_tes2');
    const okSede = await databaseService.homologarPrestacaoSede(prSede.id, sedeTes2);
    expect(okSede?.status).toBe('Aprovado');
  });

  it('5. Anti-duplicidade na homologação e devolução exige motivo obrigatório e audita trilha', async () => {
    const f10Tes = getUser('u_aline_f10');
    const f10Dir = getUser('u_olhos_f10');
    const sedeTes = getUser('u_sede_tes');

    const { prestacao: pr } = await databaseService.submeterPrestacaoComFechamento({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-11',
      enviadoPor: f10Tes.name,
      submitterUser: f10Tes
    });

    // Devolução sem motivo deve falhar
    await expect(
      databaseService.devolverPrestacaoSede(pr.id, sedeTes, '   ')
    ).rejects.toThrow(/Motivo da devolução/i);

    const devolvida = await databaseService.devolverPrestacaoSede(pr.id, sedeTes, 'Falta comprovante de energia elétrica.');
    expect(devolvida.status).toBe('Rejeitado');
    expect(devolvida.motivoRejeicao).toContain('energia elétrica');

    // Reenvio após devolução cria nova versão pendente (v2), permite ciência e homologação
    const { prestacao: reenviada } = await databaseService.submeterPrestacaoComFechamento({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-11',
      enviadoPor: f10Tes.name,
      submitterUser: f10Tes,
      observacoes: 'Comprovante anexado na v2'
    });
    expect(reenviada.versao).toBe(2);

    await databaseService.darCienciaDirigente(reenviada.id, f10Dir);
    const homologada = await databaseService.homologarPrestacaoSede(reenviada.id, sedeTes);
    expect(homologada?.status).toBe('Aprovado');

    // Duplicidade de homologação bloqueada
    await expect(
      databaseService.homologarPrestacaoSede(reenviada.id, sedeTes)
    ).rejects.toThrow(/Duplicidade bloqueada/i);

    // Resubmissão após fechamento definitivo bloqueada
    await expect(
      databaseService.submeterPrestacaoComFechamento({
        filialId: 'FILIAL_10',
        mesReferencia: '2026-11',
        enviadoPor: f10Tes.name,
        submitterUser: f10Tes
      })
    ).rejects.toThrow(/Competência já fechada|homologada e encerrada/i);
  });
});
