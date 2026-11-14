import { Filial } from '../types';
import { listFiliais } from '../mockData';

export function carregarFiliaisSanitizadas(savedJson: string | null): Filial[] {
  if (savedJson) {
    try {
      const parsed = JSON.parse(savedJson);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    } catch {}
  }
  return listFiliais;
}
