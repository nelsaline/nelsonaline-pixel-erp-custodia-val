export interface AlertaPreditivoItem {
  id: string;
  nivel: 'INFO' | 'ATENCAO' | 'CRITICO';
  titulo: string;
  descricao: string;
  recomendacao?: string;
}

export interface InsightPreditivoIA {
  id: string;
  severidade: 'BAIXA' | 'MEDIA' | 'ALTA';
  titulo: string;
  descricao: string;
  acaoSugerida?: string;
}

export interface ResultadoProjecaoIA {
  filialId: string;
  competencia: string;
  nivelRisco: 'ESTAVEL' | 'ATENCAO' | 'CRITICO';
  tituloStatus: string;
  resumoExecutivo: string;
  mediaHistoricaReceitas: number;
  mediaHistoricaDespesas: number;
  projecaoReceitasMes: number;
  projecaoDespesasMes: number;
  saldoProjetadoFimMes: number;
  insights: InsightPreditivoIA[];
  geradoEm: string;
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
