import { readSafeStorage, writeSafeStorage, rawStorageGet, rawStorageSet } from '../utils/safeStorage';

export interface SyncStatus {
  state: 'ONLINE' | 'CONTINGENCY_TEST' | 'OFFLINE_REAL';
  pendingQueueCount: number;
  isSyncing: boolean;
  formattedLastSuccessfulSync: string;
  storageError?: string;
}

class SyncService {
  private pendingQueue: any[] = [];
  private isSyncing = false;
  private isSimulatedOffline = false;
  private lastSync = new Date().toLocaleTimeString('pt-BR');
  private storageError: string | undefined;

  constructor() {
    if (typeof window !== 'undefined') {
      const queueRes = readSafeStorage<any[]>('st_sync_queue', Array.isArray);
      if (queueRes.status === 'FOUND') {
        this.pendingQueue = queueRes.data;
      } else if (queueRes.status === 'ERROR') {
        this.storageError = queueRes.message;
        console.error('[SYNC_SERVICE_INTEGRITY_ERROR]', queueRes.message);
      }
      const simRes = rawStorageGet('st_pwa_simulated_offline');
      if (simRes.ok) {
        this.isSimulatedOffline = simRes.value === 'true';
      }
    }
  }

  getPendingQueueCount(): number {
    return this.pendingQueue.length;
  }

  async enqueueOfflineItem(type: string, item: any): Promise<void> {
    const nextQueue = [...this.pendingQueue, { type, item, timestamp: new Date().toISOString() }];
    if (typeof window !== 'undefined') {
      const writeRes = writeSafeStorage('st_sync_queue', nextQueue);
      if (writeRes.ok === false) {
        this.storageError = writeRes.message;
        throw new Error(`[SYNC_QUEUE_WRITE_ERROR] ${writeRes.message}`);
      }
    }
    this.pendingQueue = nextQueue;
  }

  setSimulatedOffline(value: boolean, _user?: any, _filialId?: string): void {
    this.isSimulatedOffline = value;
    if (typeof window !== 'undefined') {
      const res = rawStorageSet('st_pwa_simulated_offline', String(value));
      if (res.ok === false) {
        this.storageError = res.message;
        throw new Error(`[SYNC_OFFLINE_FLAG_ERROR] ${res.message}`);
      }
    }
  }

  getStatus(): SyncStatus {
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    let state: SyncStatus['state'] = 'ONLINE';
    if (this.isSimulatedOffline) {
      state = 'CONTINGENCY_TEST';
    } else if (!isOnline) {
      state = 'OFFLINE_REAL';
    }

    return {
      state,
      pendingQueueCount: this.pendingQueue.length,
      isSyncing: this.isSyncing,
      formattedLastSuccessfulSync: this.lastSync,
      storageError: this.storageError
    };
  }

  async triggerSync(_user?: any, _filialId?: string): Promise<void> {
    if (this.isSyncing) return;
    this.isSyncing = true;
    try {
      await new Promise(r => setTimeout(r, 600));
      if (typeof window !== 'undefined') {
        const res = writeSafeStorage('st_sync_queue', []);
        if (res.ok === false) {
          this.storageError = res.message;
          throw new Error(`[SYNC_FLUSH_ERROR] ${res.message}`);
        }
      }
      this.pendingQueue = [];
      this.lastSync = new Date().toLocaleTimeString('pt-BR');
    } finally {
      this.isSyncing = false;
    }
  }
}

export const syncService = new SyncService();
