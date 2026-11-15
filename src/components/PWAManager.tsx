import React, { useState, useEffect } from 'react';
import {
  Smartphone,
  Wifi,
  WifiOff,
  Bell,
  RefreshCw,
  CheckCircle2,
  Send,
  AlertTriangle,
  Info,
  Download,
  Trash2,
  ShieldCheck,
  Database,
  PlusCircle,
  ArrowUpRight,
  ArrowDownLeft,
  X
} from 'lucide-react';
import { User, Filial, Receita, Despesa, ContaPagar } from '../types';
import { CONFIG_INSTITUCIONAL, getLogoUrl } from '../config/institucional';
import { syncService } from '../services/SyncService';
import { offlineStorage, OfflineOperation } from '../services/offlineStorage';
import CongregacoesSyncMonitor from './CongregacoesSyncMonitor';

interface PWAManagerProps {
  receitas: Receita[];
  despesas: Despesa[];
  contasPagar: ContaPagar[];
  currentUser: User;
  currentFilial: Filial;
  isSimulatedOffline: boolean;
  setIsSimulatedOffline: (offline: boolean) => void;
  onAddReceita: (newRec: Omit<Receita, 'id' | 'criadoEm' | 'criadoPor'>) => Promise<void> | void;
  onAddDespesa: (newDesp: Omit<Despesa, 'id' | 'criadoEm' | 'criadoPor'>) => Promise<any> | void;
  isOnline: boolean;
}

export default function PWAManager({
  currentUser,
  currentFilial,
  isSimulatedOffline,
  setIsSimulatedOffline,
  isOnline
}: PWAManagerProps) {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState<OfflineOperation[]>([]);

  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default'
  );

  const [quickType, setQuickType] = useState<'receita' | 'despesa'>('receita');
  const [quickValor, setQuickValor] = useState('');
  const [quickDesc, setQuickDesc] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [showInstallHelp, setShowInstallHelp] = useState(false);
  const [confirmClearModal, setConfirmClearModal] = useState(false);

  const loadOfflineOperations = async () => {
    try {
      const ops = await offlineStorage.getAllOperations();
      setOfflineQueue(ops);
    } catch {
      setOfflineQueue([]);
    }
  };

  useEffect(() => {
    loadOfflineOperations();
  }, []);

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    if (typeof window !== 'undefined' && window.matchMedia('(display-mode: standalone)').matches) {
      setIsInstalled(true);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstallApp = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setDeferredPrompt(null);
      }
    } else {
      setShowInstallHelp(true);
    }
  };

  const handleRequestNotificationPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setFeedback({ type: 'error', message: 'Seu navegador não oferece suporte a notificações push.' });
      return;
    }

    const permission = await Notification.requestPermission();
    setNotificationPermission(permission);

    if (permission === 'granted') {
      new Notification(CONFIG_INSTITUCIONAL.nomeFantasia, {
        body: 'Notificações de auditoria e controle de caixa ativadas com sucesso!',
        icon: CONFIG_INSTITUCIONAL.logomarca
      });
      setFeedback({ type: 'success', message: 'Notificações push ativadas com sucesso.' });
    }
  };

  const handleTriggerTestPush = () => {
    if (notificationPermission !== 'granted') {
      setFeedback({
        type: 'info',
        message: 'Ative as notificações primeiro clicando no botão "Ativar Push".'
      });
      return;
    }

    const randomVal = Math.floor(Math.random() * 800) + 200;
    const notificationTitle = `Auditoria ${CONFIG_INSTITUCIONAL.nomeFantasia}`;
    const notificationOptions = {
      body: `[Novo dízimo] Recebido PIX de R$ ${randomVal.toFixed(2)} na unidade ${currentFilial.name}.`,
      icon: CONFIG_INSTITUCIONAL.logomarca
    };

    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.ready.then((reg) => {
        reg.showNotification(notificationTitle, notificationOptions);
      });
    } else if ('Notification' in window) {
      new Notification(notificationTitle, notificationOptions);
    }
  };

  const handleAddProvisionalItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const parsedVal = parseFloat(quickValor);
    if (!quickValor || !Number.isFinite(parsedVal) || parsedVal <= 0 || !quickDesc.trim()) {
      setFeedback({ type: 'error', message: 'Por favor, preencha um valor positivo e a descrição.' });
      return;
    }

    const itemData: Record<string, unknown> = {
      data: new Date().toISOString().split('T')[0],
      filialId: currentFilial.id,
      categoria: quickType === 'receita' ? 'Dízimos' : 'Operacional',
      subcategoria: quickType === 'despesa' ? 'Material de Escritório' : undefined,
      centroCusto: quickType === 'despesa' ? 'Operacional' : undefined,
      descricao: `[OFFLINE] ${quickDesc.trim()}`,
      fornecedor: quickType === 'despesa' ? 'Fornecedor Local' : undefined,
      valor: parsedVal,
      formaPagamento: quickType === 'receita' ? 'Dinheiro' : undefined,
      responsavel: currentUser.name
    };

    try {
      await offlineStorage.addOperation({
        table: quickType === 'receita' ? 'receitas' : 'despesas',
        operation: 'INSERT',
        payload: itemData,
        filialId: currentFilial.id
      });
      await syncService.enqueueOfflineItem(quickType === 'receita' ? 'RECEITA' : 'DESPESA', itemData);
      await loadOfflineOperations();

      setQuickDesc('');
      setQuickValor('');
      setFeedback({ type: 'info', message: 'Lançamento registrado na fila offline local.' });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Falha ao enfileirar lançamento offline.' });
    }
  };

  const handleSyncQueue = async () => {
    if (offlineQueue.length === 0) return;
    setSyncing(true);
    setFeedback(null);

    try {
      const count = offlineQueue.length;
      await syncService.triggerSync(currentUser, currentFilial.id);
      await offlineStorage.clearAll();
      await loadOfflineOperations();
      setFeedback({
        type: 'success',
        message: `Dados sincronizados. ${count} lançamento(s) offline foram processados.`
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Não foi possível concluir a sincronização com o SSOT.'
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleRemoveQueueItem = async (id: string) => {
    await offlineStorage.deleteOperation(id);
    await loadOfflineOperations();
  };

  const handleClearQueue = async () => {
    await offlineStorage.clearAll();
    await loadOfflineOperations();
    setConfirmClearModal(false);
    setFeedback({ type: 'info', message: 'Fila offline local esvaziada.' });
  };

  useEffect(() => {
    const isOfflineActive = isSimulatedOffline || !isOnline;
    if (!isOfflineActive && offlineQueue.length > 0 && !syncing) {
      handleSyncQueue();
    }
  }, [isSimulatedOffline, isOnline]);

  return (
    <div className="space-y-6" id="pwa-settings-module">
      <div>
        <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
          <Smartphone className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
          Central de PWA, Offline & Sincronização
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Gerencie a persistência de dados offline parcial, o fluxo de instalação nativo e a simulação de conexões e sincronia.
        </p>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-xs flex gap-3 items-start ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/30'
              : feedback.type === 'error'
              ? 'bg-rose-50 dark:bg-rose-950/20 text-rose-800 dark:text-rose-400 border-rose-200 dark:border-rose-900/30'
              : 'bg-indigo-50 dark:bg-indigo-950/20 text-indigo-800 dark:text-indigo-400 border-indigo-200 dark:border-indigo-900/30'
          }`}
          id="sync-feedback-alert"
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          ) : feedback.type === 'error' ? (
            <AlertTriangle className="h-5 w-5 shrink-0 text-rose-600" />
          ) : (
            <Info className="h-5 w-5 shrink-0 text-indigo-600" />
          )}
          <div className="flex-1">
            <p className="font-bold">
              {feedback.type === 'success' ? 'Sincronização Realizada' : feedback.type === 'error' ? 'Aviso de Sistema' : 'Informação'}
            </p>
            <p className="mt-0.5">{feedback.message}</p>
          </div>
          <button onClick={() => setFeedback(null)} className="font-bold hover:underline shrink-0 text-[10px]">
            Fechar
          </button>
        </div>
      )}

      {showInstallHelp && (
        <div className="p-4 rounded-xl bg-indigo-50 dark:bg-indigo-950/20 text-indigo-900 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-900/30 text-xs flex justify-between gap-3">
          <div className="space-y-1">
            <p className="font-bold">Instruções de Instalação PWA:</p>
            <p>• No Chrome/Edge: Clique no ícone de instalação na barra de endereços.</p>
            <p>• No iOS (Safari): Toque em Compartilhar &gt; Adicionar à Tela de Início.</p>
            <p>• No Android: Toque no menu e escolha Instalar aplicativo.</p>
          </div>
          <button onClick={() => setShowInstallHelp(false)} className="text-indigo-600 hover:text-indigo-800 shrink-0 h-fit">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="border-b dark:border-slate-800 pb-3">
            <h3 className="font-bold text-xs text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Smartphone className="h-4 w-4 text-indigo-500" />
              1. Instalação de Aplicativo
            </h3>
            <p className="text-[10px] text-slate-400">Execute o ERP como aplicativo de desktop ou mobile sem barras de navegador.</p>
          </div>

          <div className="flex items-center gap-4 bg-slate-50 dark:bg-slate-950 p-3 rounded-xl border border-slate-100 dark:border-slate-900">
            <img
              src={getLogoUrl()}
              alt={`${CONFIG_INSTITUCIONAL.nomeFantasia} Icon`}
              className="h-16 w-16 rounded-xl shadow border border-slate-200 dark:border-slate-800 object-contain"
              referrerPolicy="no-referrer"
            />
            <div className="space-y-0.5">
              <h4 className="font-bold text-xs text-slate-800 dark:text-slate-100">{CONFIG_INSTITUCIONAL.nomeFantasia} App</h4>
              <p className="text-[10px] text-slate-400">React + Vite PWA</p>
              <div className="flex items-center gap-1.5 mt-1">
                <span className={`h-2 w-2 rounded-full ${isInstalled ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'}`} />
                <span className="text-[9px] font-bold text-slate-500">
                  {isInstalled ? 'Instalado (Standalone)' : 'Disponível para Instalação'}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <button
              onClick={handleInstallApp}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 text-xs transition shadow-md shadow-indigo-600/10"
            >
              <Download className="h-4 w-4" />
              Instalar no Computador / Celular
            </button>
            <p className="text-[9px] text-slate-400 text-center">
              Instalação nativa via Chrome, Edge ou Safari para acesso em tela cheia.
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="border-b dark:border-slate-800 pb-3">
            <h3 className="font-bold text-xs text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Wifi className="h-4 w-4 text-emerald-500" />
              2. Conectividade & Simulação
            </h3>
            <p className="text-[10px] text-slate-400">Controle o estado de rede do sistema para testar lançamentos offline.</p>
          </div>

          <div
            className={`p-4 rounded-xl border flex items-center justify-between transition-colors ${
              isSimulatedOffline
                ? 'bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-900/30 text-red-800 dark:text-red-400'
                : 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/30 text-emerald-800 dark:text-emerald-400'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {isSimulatedOffline ? <WifiOff className="h-5 w-5 shrink-0" /> : <Wifi className="h-5 w-5 shrink-0" />}
              <div>
                <p className="font-bold text-xs">{isSimulatedOffline ? 'Modo Offline Forçado' : 'Modo Online'}</p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {isSimulatedOffline ? 'Lançamentos guardados na fila local' : 'Dados atualizados em tempo real'}
                </p>
              </div>
            </div>
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${
                isSimulatedOffline
                  ? 'bg-red-200/55 dark:bg-red-950/50 text-red-800'
                  : 'bg-emerald-200/55 dark:bg-emerald-950/50 text-emerald-800'
              }`}
            >
              {isSimulatedOffline ? 'Offline' : 'Online'}
            </span>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-300">Simular Queda de Conexão:</span>
              <button
                onClick={() => setIsSimulatedOffline(!isSimulatedOffline)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  isSimulatedOffline ? 'bg-red-600' : 'bg-slate-200 dark:bg-slate-800'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                    isSimulatedOffline ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
            <p className="text-[9px] text-slate-400 leading-relaxed">
              * Ative a queda simulada para testar lançamentos em fila local. Cache local jamais certifica abertura nem libera custódia sem confirmação da fonte oficial.
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="border-b dark:border-slate-800 pb-3">
            <h3 className="font-bold text-xs text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Bell className="h-4 w-4 text-orange-500" />
              3. Notificações de Auditoria
            </h3>
            <p className="text-[10px] text-slate-400">Ative avisos de push para novos lançamentos e auditorias.</p>
          </div>

          <div className="space-y-3.5">
            <div className="flex justify-between items-center text-xs">
              <span className="text-slate-500">Status de Permissão</span>
              <span
                className={`font-bold capitalize ${
                  notificationPermission === 'granted'
                    ? 'text-emerald-500'
                    : notificationPermission === 'denied'
                    ? 'text-red-500'
                    : 'text-slate-400'
                }`}
              >
                {notificationPermission === 'granted'
                  ? 'Permitido'
                  : notificationPermission === 'denied'
                  ? 'Bloqueado'
                  : 'Não Solicitado'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                onClick={handleRequestNotificationPermission}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-950 py-2 font-bold text-slate-700 dark:text-slate-200 transition"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Ativar Push
              </button>

              <button
                onClick={handleTriggerTestPush}
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-orange-600 hover:bg-orange-700 text-white py-2 font-bold transition shadow"
              >
                <Send className="h-3.5 w-3.5" />
                Disparar Teste
              </button>
            </div>

            <div className="p-2.5 bg-slate-50 dark:bg-slate-950/40 rounded-xl border border-slate-100 dark:border-slate-800 text-[9px] text-slate-400 flex gap-1.5">
              <Info className="h-3.5 w-3.5 shrink-0 text-indigo-500 mt-0.5" />
              <span>O disparo de teste emitirá uma notificação local do navegador mostrando um exemplo de dízimo auditado em tempo real.</span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
          <div>
            <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <PlusCircle className="h-4.5 w-4.5 text-indigo-500" />
              Lançamento Offline Provisório
            </h3>
            <p className="text-[11px] text-slate-400">Esta ficha permite efetuar lançamentos rápidos sem sinal de rede para acumular na fila local.</p>
          </div>

          <form onSubmit={handleAddProvisionalItem} className="space-y-3.5 text-xs">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setQuickType('receita')}
                className={`flex-1 py-1.5 rounded-lg border text-center font-bold transition ${
                  quickType === 'receita'
                    ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-500 text-emerald-700 dark:text-emerald-400'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50'
                }`}
              >
                Receita (Dízimo/Oferta)
              </button>
              <button
                type="button"
                onClick={() => setQuickType('despesa')}
                className={`flex-1 py-1.5 rounded-lg border text-center font-bold transition ${
                  quickType === 'despesa'
                    ? 'bg-rose-50 dark:bg-rose-950/20 border-rose-500 text-rose-700 dark:text-rose-400'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50'
                }`}
              >
                Despesa (Gasto/Compra)
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400">VALOR DO LANÇAMENTO (R$)</label>
              <input
                type="number"
                step="0.01"
                required
                placeholder="Ex: 150,00"
                value={quickValor}
                onChange={(e) => setQuickValor(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent px-3 py-2 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400">DESCRIÇÃO / DETALHES</label>
              <input
                type="text"
                required
                placeholder={quickType === 'receita' ? 'Ex: Dízimo devocional de membros' : 'Ex: Compra de materiais de limpeza'}
                value={quickDesc}
                onChange={(e) => setQuickDesc(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent px-3 py-2 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <button
              type="submit"
              disabled={!isSimulatedOffline}
              className={`w-full inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
                isSimulatedOffline
                  ? 'bg-slate-800 dark:bg-slate-200 hover:bg-slate-900 dark:hover:bg-white text-white dark:text-slate-900 shadow'
                  : 'bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-400 cursor-not-allowed'
              }`}
            >
              <PlusCircle className="h-4 w-4" />
              Lançar na Fila Offline
            </button>
            {!isSimulatedOffline && (
              <p className="text-[9px] text-amber-500 font-medium text-center">
                * Ative o &quot;Modo Offline Forçado&quot; acima para habilitar o lançamento provisório nesta tela.
              </p>
            )}
          </form>
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex justify-between items-center border-b dark:border-slate-800 pb-2">
              <div>
                <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <Database className="h-4.5 w-4.5 text-indigo-500" />
                  Fila de Sincronização Local ({offlineQueue.length})
                </h3>
                <p className="text-[11px] text-slate-400">Estes itens estão retidos localmente e aguardam confirmação da fonte oficial (SSOT).</p>
              </div>

              {offlineQueue.length > 0 && (
                <button
                  onClick={() => setConfirmClearModal(true)}
                  className="text-[10px] text-red-500 font-bold hover:underline flex items-center gap-0.5"
                  title="Limpar Fila"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Esvaziar
                </button>
              )}
            </div>

            {offlineQueue.length === 0 ? (
              <div className="p-8 text-center text-slate-400 space-y-2">
                <CheckCircle2 className="h-10 w-10 text-slate-300 dark:text-slate-700 mx-auto" />
                <p className="text-xs font-semibold">Tudo Sincronizado!</p>
                <p className="text-[10px] max-w-[280px] mx-auto text-slate-400">
                  Nenhum lançamento está retido na fila local. Todos os dados estão consolidados.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto text-xs max-h-48 overflow-y-auto border border-slate-100 dark:border-slate-800 rounded-xl">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 dark:bg-slate-950/50 text-[10px] text-slate-400 uppercase font-bold border-b dark:border-slate-800">
                    <tr>
                      <th className="p-2.5">Tipo</th>
                      <th className="p-2.5">Descrição</th>
                      <th className="p-2.5 text-right">Valor</th>
                      <th className="p-2.5 text-center">Status</th>
                      <th className="p-2.5 text-center">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {offlineQueue.map((item) => {
                      const isReceita = item.table === 'receitas';
                      const desc = String(item.payload?.descricao || 'Registro Offline');
                      const val = Number(item.payload?.valor) || 0;
                      return (
                        <tr key={item.id} className="border-b last:border-b-0 dark:border-slate-800 text-[11px] hover:bg-slate-50/50">
                          <td className="p-2.5">
                            <span
                              className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[9px] font-bold ${
                                isReceita
                                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-400'
                                  : 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-400'
                              }`}
                            >
                              {isReceita ? <ArrowUpRight className="h-2.5 w-2.5" /> : <ArrowDownLeft className="h-2.5 w-2.5" />}
                              {isReceita ? 'Receita' : 'Despesa'}
                            </span>
                          </td>
                          <td className="p-2.5 font-medium text-slate-600 dark:text-slate-300 truncate max-w-[150px]" title={desc}>
                            {desc}
                          </td>
                          <td className="p-2.5 text-right font-bold text-slate-700 dark:text-slate-300">
                            {val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                          </td>
                          <td className="p-2.5 text-center">
                            <span className="inline-flex items-center gap-0.5 text-[9px] bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200/40 px-1.5 py-0.5 rounded-full font-bold">
                              Pendente
                            </span>
                          </td>
                          <td className="p-2.5 text-center">
                            <button
                              onClick={() => handleRemoveQueueItem(item.id)}
                              className="p-1 rounded text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition"
                              title="Remover Item"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {offlineQueue.length > 0 && (
            <div className="pt-3 border-t dark:border-slate-800 flex items-center justify-between gap-4">
              <div className="text-[10px] text-slate-400 max-w-[280px]">
                {isSimulatedOffline ? (
                  <span className="text-amber-500 font-medium flex items-center gap-1">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Sincronização desativada enquanto estiver offline.
                  </span>
                ) : (
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Conexão online ativa. Pronto para sincronizar.
                  </span>
                )}
              </div>

              <button
                onClick={handleSyncQueue}
                disabled={syncing || isSimulatedOffline}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition shadow ${
                  syncing || isSimulatedOffline
                    ? 'bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-400 cursor-not-allowed'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                }`}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Sincronizando...' : 'Sincronizar Fila Agora'}
              </button>
            </div>
          )}
        </div>
      </div>

      {(currentUser.role === 'ADMIN' || currentUser.role === 'PASTOR' || currentUser.filialId === 'SEDE') && (
        <CongregacoesSyncMonitor />
      )}

      <div className="bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
        <h3 className="font-bold text-xs text-slate-600 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
          <Info className="h-4 w-4 text-indigo-500" />
          Como funciona a tolerância a falhas offline em {CONFIG_INSTITUCIONAL.nomeFantasia}?
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-slate-600 dark:text-slate-400">
          <div className="space-y-1.5">
            <h4 className="font-bold text-slate-800 dark:text-slate-200">1. Consulta de Relatórios e DRE</h4>
            <p className="text-[11px] leading-relaxed">
              O Service Worker armazena os relatórios gerados recentemente e o Livro Caixa em cache local do navegador para leitura offline, preservando a distinção entre cache e SSOT.
            </p>
          </div>
          <div className="space-y-1.5">
            <h4 className="font-bold text-slate-800 dark:text-slate-200">2. Lançamentos Offline e Fila Local</h4>
            <p className="text-[11px] leading-relaxed">
              Quando sem conexão, operações críticas de homologação e certificação permanecem bloqueadas (fail-closed), enquanto a fila local registra rascunhos pendentes de envio.
            </p>
          </div>
          <div className="space-y-1.5">
            <h4 className="font-bold text-slate-800 dark:text-slate-200">3. Sincronização Auditada</h4>
            <p className="text-[11px] leading-relaxed">
              Assim que a conexão é restabelecida, a retransmissão envia os registros pendentes ao backend oficial para validação de custódia e competência.
            </p>
          </div>
        </div>
      </div>

      {confirmClearModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 max-w-sm w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-rose-500" />
              Esvaziar Fila Offline?
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tem certeza que deseja excluir todos os {offlineQueue.length} lançamentos offline pendentes desta fila local?
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setConfirmClearModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300"
              >
                Cancelar
              </button>
              <button
                onClick={handleClearQueue}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
              >
                Esvaziar Fila
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
