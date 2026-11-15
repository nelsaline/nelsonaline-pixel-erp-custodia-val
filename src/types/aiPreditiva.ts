export interface AlertaPreditivoItem {
  id: string;
  nivel: 'INFO' | 'ATENCAO' | 'CRITICO';
  titulo: string;
  descricao: string;
  recomendacao?: string;
}

export interface ProjecaoFacilResult {
  filialId: string;
  competencia: string;
  receitaProjetada: number;
  despesaProjetada: number;
  saldoProjetado: number;
  tendenciaArrecadacaoPct: number;
  riscoDeficit: boolean;
  confiancaPercentual: number;
  resumoExecutivo: string;
  alertas: AlertaPreditivoItem[];
  geradoEm: string;
}
