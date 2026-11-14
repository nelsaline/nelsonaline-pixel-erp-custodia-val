import { Filial } from '../types';
import { listFiliais } from '../mockData';

export function carregarFiliaisSanitizadas(savedJson: string | null): Filial[] {
  if (savedJson) {
    try {
      const parsed = JSON.parse(savedJson);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    } catch (err) {
      console.error('[CONSOLIDACAO_ENGINE_INTEGRITY_ERROR] JSON inválido em st_filiais:', err);
      throw new Error('[CONSOLIDACAO_ENGINE_INTEGRITY_ERROR] Lista de congregações corrompida no armazenamento local.');
    }
  }
  return listFiliais;
}
