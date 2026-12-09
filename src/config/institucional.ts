export interface ConfiguracaoInstitucional {
  nomeFantasia: string;
  razaoSocial: string;
  ministerio: string;
  cnpj: string;
  versaoSistema: string;
  erpVersionLabel: string;
  nome?: string;
  sigla?: string;
  legalNameLine1?: string;
  legalNameLine2?: string;
  logomarca?: string;
  endereco?: string;
  cidade?: string;
  estado?: string;
  telefone?: string;
  emailContato?: string;
  emailInstitucional?: string;
  pastorPresidente?: string;
  presidente?: string;
  tesoureiroGeral?: string;
  tokenPlaceholder?: string;
  assinaturasOficiais?: {
    presidente: { nome: string; cargo: string };
    tesoureiro: { nome: string; cargo: string };
    segundoTesoureiro?: { nome: string; cargo: string };
    conselhoFiscal: { nome: string; cargo: string };
  };
}

export const CONFIG_INSTITUCIONAL: ConfiguracaoInstitucional = {
  nomeFantasia: 'AD Brás Paraíba',
  razaoSocial: 'Igreja Evangélica Assembleia de Deus do Brás — Ministério de Madureira no Estado da Paraíba',
  ministerio: 'Ministério de Madureira — Estado da Paraíba',
  cnpj: '00.000.000/0001-00',
  versaoSistema: '1.4.5',
  erpVersionLabel: 'v1.4.5',
  nome: 'AD Brás Paraíba',
  sigla: 'ADBRAS',
  legalNameLine1: 'Igreja Evangélica Assembleia de Deus do Brás',
  legalNameLine2: 'Ministério de Madureira no Estado da Paraíba',
  logomarca: '/logo_adbras.png',
  endereco: 'João Pessoa - PB',
  cidade: 'João Pessoa',
  estado: 'PB',
  telefone: '(83) 99999-9999',
  emailContato: 'contato@adbras.org.br',
  emailInstitucional: 'tesouraria@adbraspb.org.br',
  pastorPresidente: 'Pr. Presidente da Mesa Diretora',
  presidente: 'Pr. Presidente da Mesa Diretora',
  tesoureiroGeral: 'Tesouraria Geral da Sede',
  tokenPlaceholder: '000000',
  assinaturasOficiais: {
    presidente: { nome: 'Pr. Presidente da Mesa Diretora', cargo: 'Presidente' },
    tesoureiro: { nome: 'Tesouraria Geral da Sede', cargo: '1º Tesoureiro' },
    segundoTesoureiro: { nome: '2º Tesoureiro da Sede', cargo: '2º Tesoureiro' },
    conselhoFiscal: { nome: 'Conselho Fiscal', cargo: 'Conselho Fiscal' }
  }
};

export const SYSTEM_CONFIG = {
  nomeSistema: 'ERP Financeiro AD Brás Paraíba',
  versao: CONFIG_INSTITUCIONAL.versaoSistema,
  erpVersionLabel: CONFIG_INSTITUCIONAL.erpVersionLabel,
  legalNameLine1: CONFIG_INSTITUCIONAL.legalNameLine1,
  legalNameLine2: CONFIG_INSTITUCIONAL.legalNameLine2,
  logoPadrao: '/logo_adbras.png',
  logoOficial: '/logo_adbras_oficial_original.jpg',
  tokenPlaceholder: '000000',
  moedaPadrao: 'BRL',
  percentualRepassePadrao: 30,
};

export function getLogoUrl(): string {
  return CONFIG_INSTITUCIONAL.logomarca || SYSTEM_CONFIG.logoPadrao;
}
