export interface SyncStatus {
  state: 'ONLINE' | 'CONTINGENCY_TEST' | 'OFFLINE_REAL';
  pendingQueueCount: number;
  isSyncing: boolean;
  formattedLastSuccessfulSync: string;
}

class SyncService {
  private pendingQueue: any[] = [];
  private isSyncing = false;
  private isSimulatedOffline = false;
  private lastSync = new Date().toLocaleTimeString('pt-BR');

  constructor() {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('st_sync_queue');
      if (saved) {
        try { this.pendingQueue = JSON.parse(saved); } catch {}
      }
      this.isSimulatedOffline = localStorage.getItem('st_pwa_simulated_offline') === 'true';
    }
  }

  getPendingQueueCount(): number {
    return this.pendingQueue.length;
  }

  async enqueueOfflineItem(type: string, item: any): Promise<void> {
    this.pendingQueue.push({ type, item, timestamp: new Date().toISOString() });
    if (typeof window !== 'undefined') {
      localStorage.setItem('st_sync_queue', JSON.stringify(this.pendingQueue));
    }
  }

  setSimulatedOffline(value: boolean, user?: any, filialId?: string): void {
    this.isSimulatedOffline = value;
    if (typeof window !== 'undefined') {
      localStorage.setItem('st_pwa_simulated_offline', String(value));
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
      formattedLastSuccessfulSync: this.lastSync
    };
  }

  async triggerSync(user?: any, filialId?: string): Promise<void> {
    if (this.isSyncing) return;
    this.isSyncing = true;
    try {
      await new Promise(r => setTimeout(r, 600));
      this.pendingQueue = [];
      if (typeof window !== 'undefined') {
        localStorage.setItem('st_sync_queue', JSON.stringify([]));
      }
      this.lastSync = new Date().toLocaleTimeString('pt-BR');
    } finally {
      this.isSyncing = false;
    }
  }
}

export const syncService = new SyncService();
