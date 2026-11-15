export function obterDataSugeridaCompetencia(competenciaAtiva: string): string {
  if (!competenciaAtiva || !/^\d{4}-\d{2}$/.test(competenciaAtiva)) {
    return new Date().toISOString().split('T')[0];
  }

  const hojeStr = new Date().toISOString().split('T')[0];
  const compHoje = hojeStr.slice(0, 7);

  if (compHoje === competenciaAtiva) {
    return hojeStr;
  }

  const [ano, mes] = competenciaAtiva.split('-').map(Number);
  const ultimoDiaMes = new Date(ano, mes, 0).getDate();
  const diaFormatado = String(ultimoDiaMes).padStart(2, '0');
  return `${competenciaAtiva}-${diaFormatado}`;
}

export function validarDataPertenceCompetencia(dataStr: string, competenciaAtiva: string): boolean {
  if (!dataStr || !competenciaAtiva) return true;
  return dataStr.slice(0, 7) === competenciaAtiva;
}

export function obterCompetenciaDespesa(despesa: {
  competenciaContabil?: string;
  dataPagamento?: string;
  data?: string;
}): string {
  if (despesa.competenciaContabil && /^\d{4}-\d{2}$/.test(despesa.competenciaContabil)) {
    return despesa.competenciaContabil;
  }
  if (despesa.dataPagamento && despesa.dataPagamento.length >= 7) {
    return despesa.dataPagamento.slice(0, 7);
  }
  return (despesa.data || '').slice(0, 7);
}
