export interface ConfiguracaoInstitucional {
  nomeFantasia: string;
  razaoSocial: string;
  cnpj: string;
  versaoSistema: string;
  logomarca?: string;
  endereco?: string;
  telefone?: string;
  emailContato?: string;
}

export const CONFIG_INSTITUCIONAL: ConfiguracaoInstitucional = {
  nomeFantasia: "AD Brás Paraíba",
  razaoSocial: "Igreja Evangélica Assembléia de Deus Ministério de Madureira no Estado da Paraíba",
  cnpj: "00.000.000/0001-00",
  versaoSistema: "1.4.5",
  logomarca: "/logo.png",
  endereco: "João Pessoa - PB",
  telefone: "(83) 99999-9999",
  emailContato: "contato@adbras.org.br"
};
