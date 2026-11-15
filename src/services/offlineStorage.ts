import { getStoredStrict, setStoredStrict } from '../utils/safeStorage';

export interface OfflineOperation {
  id: string;
  table: string;
  operation: 'INSERT' | 'UPDATE' | 'DELETE';
  payload: Record<string, unknown>;
  filialId?: string;
  createdAt: string;
  retries?: number;
  error?: string;
}

const OFFLINE_QUEUE_KEY = 'st_offline_operations_queue';

export const offlineStorage = {
  async getAllOperations(): Promise<OfflineOperation[]> {
    return getStoredStrict<OfflineOperation[]>(OFFLINE_QUEUE_KEY, {
      labFallback: [],
      isCriticalFinancial: false
    });
  },

  async addOperation(op: Omit<OfflineOperation, 'id' | 'createdAt'>): Promise<OfflineOperation> {
    const list = await this.getAllOperations();
    const item: OfflineOperation = {
      ...op,
      id: `off_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString()
    };
    setStoredStrict(OFFLINE_QUEUE_KEY, [item, ...list]);
    return item;
  },

  async deleteOperation(id: string): Promise<void> {
    const list = await this.getAllOperations();
    setStoredStrict(
      OFFLINE_QUEUE_KEY,
      list.filter(o => o.id !== id)
    );
  },

  async clearAll(): Promise<void> {
    setStoredStrict(OFFLINE_QUEUE_KEY, []);
  }
};
