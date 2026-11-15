export interface ConfiguracaoInstitucional {
  nomeFantasia: string;
  razaoSocial: string;
  ministerio: string;
  cnpj: string;
  versaoSistema: string;
  erpVersionLabel: string;
  logomarca?: string;
  endereco?: string;
  cidade?: string;
  estado?: string;
  telefone?: string;
  emailContato?: string;
  emailInstitucional?: string;
  pastorPresidente?: string;
  tesoureiroGeral?: string;
}

export const CONFIG_INSTITUCIONAL: ConfiguracaoInstitucional = {
  nomeFantasia: 'AD Brás Paraíba',
  razaoSocial: 'Igreja Evangélica Assembleia de Deus do Brás — Ministério de Madureira no Estado da Paraíba',
  ministerio: 'Ministério de Madureira — Estado da Paraíba',
  cnpj: '00.000.000/0001-00',
  versaoSistema: '1.4.5',
  erpVersionLabel: 'v1.4.5',
  logomarca: '/logo_adbras.png',
  endereco: 'João Pessoa - PB',
  cidade: 'João Pessoa',
  estado: 'PB',
  telefone: '(83) 99999-9999',
  emailContato: 'contato@adbras.org.br',
  emailInstitucional: 'tesouraria@adbraspb.org.br',
  pastorPresidente: 'Pr. Presidente da Mesa Diretora',
  tesoureiroGeral: 'Tesouraria Geral da Sede',
};

export const SYSTEM_CONFIG = {
  nomeSistema: 'ERP Financeiro AD Brás Paraíba',
  versao: CONFIG_INSTITUCIONAL.versaoSistema,
  erpVersionLabel: CONFIG_INSTITUCIONAL.erpVersionLabel,
  logoPadrao: '/logo_adbras.png',
  logoOficial: '/logo_adbras_oficial_original.jpg',
  tokenPlaceholder: '000000',
  moedaPadrao: 'BRL',
  percentualRepassePadrao: 30,
};

export function getLogoUrl(): string {
  return CONFIG_INSTITUCIONAL.logomarca || SYSTEM_CONFIG.logoPadrao;
}
