/**
 * CAMADA DE ABSTRAÇÃO DE PERSISTÊNCIA E MAPEAMENTO SSOT (LOTE 4B)
 * ERP Financeiro e Patrimonial AD Brás Paraíba
 * 
 * Fornece mappers determinísticos entre os modelos TypeScript (camelCase)
 * e o esquema PostgreSQL/Supabase (snake_case), garantindo conversão
 * de valores monetários, competências e isolamento por congregação.
 */

import { Receita, Despesa, PrestacaoContas, User } from '../types';

export interface DbReceitaRow {
  id: string;
  filial_id: string;
  data: string;
  categoria: string;
  valor: number;
  forma_pagamento: string;
  meio_financeiro?: string;
  descricao?: string;
  criado_em?: string;
  criado_por?: string;
  cancelado?: boolean;
  status_contabil?: string;
  registro_original_id?: string;
  motivo_retificacao?: string;
  retificado_em?: string;
  retificado_por?: string;
  sessao_culto_key?: string;
}

export interface DbDespesaRow {
  id: string;
  filial_id: string;
  data: string;
  categoria: string;
  subcategoria?: string;
  centro_custo?: string;
  descricao?: string;
  fornecedor?: string;
  valor: number;
  forma_pagamento: string;
  meio_financeiro?: string;
  status?: string;
  comprovante_nome?: string;
  comprovante_url?: string;
  comprovante_path?: string;
  comprovante_tipo?: string;
  comprovante_estado?: string;
  responsavel?: string;
  observacoes?: string;
  motivo_recusa?: string;
  criado_em?: string;
  criado_por?: string;
  cancelado?: boolean;
  status_contabil?: string;
  registro_original_id?: string;
  motivo_retificacao?: string;
  retificado_em?: string;
  retificado_por?: string;
  conta_pagar_id?: string;
  tipo_repasse?: string;
}

export interface DbPrestacaoRow {
  id: string;
  filial_id: string;
  mes_referencia: string;
  status: string;
  situacao?: string;
  versao?: number;
  visto_dirigente_local?: boolean;
  visto_por_uid?: string;
  data_visto_dirigente?: string;
  enviado_em?: string;
  enviado_por?: string;
  enviado_por_uid?: string;
  analisado_em?: string;
  analisado_por?: string;
  analisado_por_uid?: string;
  motivo_rejeicao?: string;
  observacoes?: string;
  hash_integridade?: string;
  snapshot_financeiro?: any;
  fechado_em?: string;
}

export interface DbUsuarioRow {
  id: string;
  uid?: string;
  nome: string;
  email: string;
  perfil: string;
  igreja_id: string;
  ativo?: boolean;
  created_at?: string;
}

export function mapReceitaToDb(r: Receita): DbReceitaRow {
  return {
    id: r.id,
    filial_id: r.filialId,
    data: r.data,
    categoria: r.categoria,
    valor: Number(Number(r.valor).toFixed(2)),
    forma_pagamento: r.formaPagamento,
    meio_financeiro: r.meioFinanceiro,
    descricao: r.descricao,
    criado_em: r.criadoEm,
    criado_por: r.criadoPor,
    cancelado: r.cancelado ?? false,
    status_contabil: r.statusContabil,
    registro_original_id: r.registroOriginalId,
    motivo_retificacao: r.motivoRetificacao,
    retificado_em: r.retificadoEm,
    retificado_por: r.retificadoPor,
    sessao_culto_key: r.sessaoCultoKey
  };
}

export function mapReceitaFromDb(row: DbReceitaRow): Receita {
  return {
    id: row.id,
    filialId: row.filial_id,
    data: row.data,
    categoria: row.categoria,
    valor: Number(row.valor),
    formaPagamento: row.forma_pagamento,
    meioFinanceiro: row.meio_financeiro as any,
    descricao: row.descricao || '',
    criadoEm: row.criado_em,
    criadoPor: row.criado_por,
    cancelado: row.cancelado ?? false,
    statusContabil: row.status_contabil,
    registroOriginalId: row.registro_original_id,
    motivoRetificacao: row.motivo_retificacao,
    retificadoEm: row.retificado_em,
    retificadoPor: row.retificado_por,
    sessaoCultoKey: row.sessao_culto_key
  };
}

export function mapDespesaToDb(d: Despesa): DbDespesaRow {
  return {
    id: d.id,
    filial_id: d.filialId,
    data: d.data,
    categoria: d.categoria,
    subcategoria: d.subcategoria,
    centro_custo: d.centroCusto,
    descricao: d.descricao,
    fornecedor: d.fornecedor,
    valor: Number(Number(d.valor).toFixed(2)),
    forma_pagamento: d.formaPagamento,
    meio_financeiro: d.meioFinanceiro,
    status: d.status,
    comprovante_nome: d.comprovanteNome,
    comprovante_url: d.comprovanteUrl,
    comprovante_path: d.comprovantePath,
    comprovante_tipo: d.comprovanteTipo,
    comprovante_estado: d.comprovanteEstado,
    responsavel: d.responsavel,
    observacoes: d.observacoes,
    motivo_recusa: d.motivoRecusa,
    criado_em: d.criadoEm,
    criado_por: d.criadoPor,
    cancelado: d.cancelado ?? false,
    status_contabil: d.statusContabil,
    registro_original_id: d.registroOriginalId,
    motivo_retificacao: d.motivoRetificacao,
    retificado_em: d.retificadoEm,
    retificado_por: d.retificadoPor,
    conta_pagar_id: d.contaPagarId,
    tipo_repasse: d.tipoRepasse
  };
}

export function mapDespesaFromDb(row: DbDespesaRow): Despesa {
  return {
    id: row.id,
    filialId: row.filial_id,
    data: row.data,
    categoria: row.categoria,
    subcategoria: row.subcategoria,
    centroCusto: row.centro_custo,
    descricao: row.descricao || '',
    fornecedor: row.fornecedor,
    valor: Number(row.valor),
    formaPagamento: row.forma_pagamento,
    meioFinanceiro: row.meio_financeiro as any,
    status: row.status,
    comprovanteNome: row.comprovante_nome,
    comprovanteUrl: row.comprovante_url,
    comprovantePath: row.comprovante_path,
    comprovanteTipo: row.comprovante_tipo,
    comprovanteEstado: row.comprovante_estado,
    responsavel: row.responsavel,
    observacoes: row.observacoes,
    motivoRecusa: row.motivo_recusa,
    criadoEm: row.criado_em,
    criadoPor: row.criado_por,
    cancelado: row.cancelado ?? false,
    statusContabil: row.status_contabil,
    registroOriginalId: row.registro_original_id,
    motivoRetificacao: row.motivo_retificacao,
    retificadoEm: row.retificado_em,
    retificadoPor: row.retificado_por,
    contaPagarId: row.conta_pagar_id,
    tipoRepasse: row.tipo_repasse as any
  };
}

export function mapPrestacaoToDb(p: PrestacaoContas): DbPrestacaoRow {
  return {
    id: p.id,
    filial_id: p.filialId,
    mes_referencia: p.mesReferencia,
    status: p.status,
    situacao: p.situacao,
    versao: p.versao ?? 1,
    visto_dirigente_local: p.vistoDirigenteLocal ?? false,
    visto_por_uid: p.vistoPorUid,
    data_visto_dirigente: p.dataVistoDirigente,
    enviado_em: p.enviadoEm,
    enviado_por: p.enviadoPor,
    enviado_por_uid: p.enviadoPorUid,
    analisado_em: p.analisadoEm,
    analisado_por: p.analisadoPor,
    analisado_por_uid: p.analisadoPorUid,
    motivo_rejeicao: p.motivoRejeicao,
    observacoes: p.observacoes,
    hash_integridade: p.hashIntegridade,
    snapshot_financeiro: p.snapshotFinanceiro,
    fechado_em: p.fechadoEm
  };
}

export function mapPrestacaoFromDb(row: DbPrestacaoRow): PrestacaoContas {
  return {
    id: row.id,
    filialId: row.filial_id,
    mesReferencia: row.mes_referencia,
    status: row.status,
    situacao: row.situacao,
    versao: row.versao ?? 1,
    vistoDirigenteLocal: row.visto_dirigente_local ?? false,
    vistoPorUid: row.visto_por_uid,
    dataVistoDirigente: row.data_visto_dirigente,
    enviadoEm: row.enviado_em,
    enviadoPor: row.enviado_por,
    enviadoPorUid: row.enviado_por_uid,
    analisadoEm: row.analisado_em,
    analisadoPor: row.analisado_por,
    analisadoPorUid: row.analisado_por_uid,
    motivoRejeicao: row.motivo_rejeicao,
    observacoes: row.observacoes,
    hashIntegridade: row.hash_integridade,
    snapshotFinanceiro: row.snapshot_financeiro,
    fechadoEm: row.fechado_em
  };
}

export function mapUsuarioFromDb(row: DbUsuarioRow): User {
  const filialNorm =
    row.igreja_id === 'FILIAL_SEDE' || row.igreja_id === 'SEDE'
      ? 'SEDE'
      : row.igreja_id || 'SEDE';
  return {
    id: row.uid || row.id,
    name: row.nome || row.email,
    email: row.email,
    role: row.perfil as any,
    filialId: filialNorm,
    ativo: row.ativo !== false
  };
}
