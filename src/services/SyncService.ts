import { readSafeStorage, writeSafeStorage, rawStorageGet, rawStorageSet } from '../utils/safeStorage';

export interface SyncStatus {
  state: 'ONLINE' | 'CONTINGENCY_TEST' | 'OFFLINE_REAL';
  pendingQueueCount: number;
  isSyncing: boolean;
  isSimulatedOffline: boolean;
  formattedLastSuccessfulSync: string;
  storageError?: string;
  lastSyncError?: string;
  hasSyncDivergence: boolean;
  divergenceReason?: string;
  syncFeedback?: { type: 'success' | 'error' | 'info'; message: string };
}

class SyncService {
  private pendingQueue: any[] = [];
  private isSyncing = false;
  private isSimulatedOffline = false;
  private lastSync = new Date().toLocaleTimeString('pt-BR');
  private storageError: string | undefined;
  private lastSyncError: string | undefined;
  private divergenceReason: string | undefined;
  private syncFeedback: SyncStatus['syncFeedback'] = undefined;
  private listeners = new Set<(status: SyncStatus) => void>();

  constructor() {
    if (typeof window !== 'undefined') {
      const queueRes = readSafeStorage<any[]>('st_sync_queue', Array.isArray);
      if (queueRes.status === 'FOUND') {
        this.pendingQueue = queueRes.data;
        if (this.pendingQueue.length > 0) {
          this.divergenceReason = `${this.pendingQueue.length} item(ns) na fila offline aguardando confirmação do SSOT.`;
        }
      } else if (queueRes.status === 'ERROR') {
        this.storageError = queueRes.message;
        this.divergenceReason = `Erro de integridade na fila offline: ${queueRes.message}`;
        console.error('[SYNC_SERVICE_INTEGRITY_ERROR]', queueRes.message);
      }
      const simRes = rawStorageGet('st_pwa_simulated_offline');
      if (simRes.ok) {
        this.isSimulatedOffline = simRes.value === 'true';
      }
    }
  }

  private emit(): void {
    const status = this.getStatus();
    this.listeners.forEach(cb => {
      try {
        cb(status);
      } catch (err) {
        console.error('[SYNC_LISTENER_ERROR]', err);
      }
    });
  }

  subscribe(cb: (status: SyncStatus) => void): () => void {
    this.listeners.add(cb);
    cb(this.getStatus());
    return () => {
      this.listeners.delete(cb);
    };
  }

  clearSyncFeedback(): void {
    this.syncFeedback = undefined;
    this.emit();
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
        this.emit();
        throw new Error(`[SYNC_QUEUE_WRITE_ERROR] ${writeRes.message}`);
      }
    }
    this.pendingQueue = nextQueue;
    this.divergenceReason = `${nextQueue.length} item(ns) pendente(s) localmente sem confirmação do SSOT.`;
    this.syncFeedback = { type: 'info', message: `Item enfileirado offline (${nextQueue.length} pendente(s)).` };
    this.emit();
  }

  setSimulatedOffline(value: boolean, _user?: any, _filialId?: string): void {
    this.isSimulatedOffline = value;
    if (typeof window !== 'undefined') {
      const res = rawStorageSet('st_pwa_simulated_offline', String(value));
      if (res.ok === false) {
        this.storageError = res.message;
        this.emit();
        throw new Error(`[SYNC_OFFLINE_FLAG_ERROR] ${res.message}`);
      }
    }
    this.syncFeedback = value
      ? { type: 'info', message: 'Modo local de teste ativado. Dados aguardando reconexão.' }
      : { type: 'success', message: 'Conexão com a Sede restabelecida.' };
    this.emit();
  }

  validateSyncWithSSOT(params: {
    ssotAvailable: boolean;
    ssotHash?: string;
    localHash?: string;
  }): { synchronized: boolean; divergent: boolean; reason?: string } {
    if (this.storageError) {
      this.divergenceReason = this.storageError;
      this.emit();
      return { synchronized: false, divergent: true, reason: this.storageError };
    }
    if (!params.ssotAvailable) {
      const reason = 'Fonte oficial (SSOT) indisponível: estado local não pode ser confirmado como sincronizado.';
      this.divergenceReason = reason;
      this.emit();
      return { synchronized: false, divergent: true, reason };
    }
    if (this.pendingQueue.length > 0) {
      const reason = `Existem ${this.pendingQueue.length} operação(ões) na fila offline pendentes de sincronização.`;
      this.divergenceReason = reason;
      this.emit();
      return { synchronized: false, divergent: true, reason };
    }
    if (params.ssotHash && params.localHash && params.ssotHash !== params.localHash) {
      const reason = `Divergência de integridade entre cache local (${params.localHash}) e SSOT (${params.ssotHash}).`;
      this.divergenceReason = reason;
      this.emit();
      return { synchronized: false, divergent: true, reason };
    }
    this.divergenceReason = undefined;
    this.lastSyncError = undefined;
    this.emit();
    return { synchronized: true, divergent: false };
  }

  getStatus(): SyncStatus {
    const isOnline =
      typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
        ? navigator.onLine
        : true;
    let state: SyncStatus['state'] = 'ONLINE';
    if (this.isSimulatedOffline) {
      state = 'CONTINGENCY_TEST';
    } else if (!isOnline) {
      state = 'OFFLINE_REAL';
    }

    const hasSyncDivergence = Boolean(
      this.storageError || this.lastSyncError || this.divergenceReason || this.pendingQueue.length > 0
    );

    return {
      state,
      pendingQueueCount: this.pendingQueue.length,
      isSyncing: this.isSyncing,
      isSimulatedOffline: this.isSimulatedOffline,
      formattedLastSuccessfulSync: this.lastSync,
      storageError: this.storageError,
      lastSyncError: this.lastSyncError,
      hasSyncDivergence,
      divergenceReason: this.divergenceReason,
      syncFeedback: this.syncFeedback,
    };
  }

  async triggerSync(
    _user?: any,
    _filialId?: string,
    remoteSyncFn?: (queue: any[]) => Promise<{ ok: boolean; error?: string }>
  ): Promise<void> {
    if (this.isSyncing) return;
    this.isSyncing = true;
    this.emit();
    try {
      const isOnline =
        typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
          ? navigator.onLine
          : true;
      if (this.isSimulatedOffline || !isOnline) {
        const msg = 'Sincronização bloqueada: dispositivo em modo offline. Fila local preservada.';
        this.lastSyncError = msg;
        this.divergenceReason = msg;
        this.syncFeedback = { type: 'error', message: msg };
        throw new Error(`[SYNC_OFFLINE_BLOCKED] ${msg}`);
      }

      if (remoteSyncFn) {
        const remoteRes = await remoteSyncFn(this.pendingQueue);
        if (!remoteRes.ok) {
          const msg = remoteRes.error || 'Falha ao confirmar sincronização com o SSOT remoto.';
          this.lastSyncError = msg;
          this.divergenceReason = msg;
          this.syncFeedback = { type: 'error', message: msg };
          throw new Error(`[SYNC_REMOTE_ERROR] ${msg}`);
        }
      } else {
        await new Promise(r => setTimeout(r, 100));
      }

      if (typeof window !== 'undefined') {
        const res = writeSafeStorage('st_sync_queue', []);
        if (res.ok === false) {
          this.storageError = res.message;
          this.syncFeedback = { type: 'error', message: res.message };
          throw new Error(`[SYNC_FLUSH_ERROR] ${res.message}`);
        }
      }
      this.pendingQueue = [];
      this.lastSyncError = undefined;
      this.divergenceReason = undefined;
      this.lastSync = new Date().toLocaleTimeString('pt-BR');
      this.syncFeedback = { type: 'success', message: 'Sincronização concluída com a Sede.' };
    } finally {
      this.isSyncing = false;
      this.emit();
    }
  }
  async syncAll(): Promise<void> {
    return this.triggerSync();
  }
}

export const syncService = new SyncService();
