import React, { useState } from 'react';
import { TransacaoBancaria, Receita, Despesa, User, Filial } from '../types';
import { CONFIG_INSTITUCIONAL } from '../config/institucional';
import { isReceitaAtivaParaCalculo, isDespesaAtivaParaCalculo } from '../utils/financeiroSegregado';
import { readSafeStorage, writeSafeStorage } from '../utils/safeStorage';
import {
  UploadCloud,
  FileText,
  CheckCircle2,
  AlertCircle,
  Search,
  Link2,
  Check,
  RefreshCw,
  Plus,
  ArrowUpRight,
  ArrowDownLeft,
  X
} from 'lucide-react';

interface ConciliacaoBancariaProps {
  receitas: Receita[];
  despesas: Despesa[];
  onAddReceita: (newRec: Omit<Receita, 'id' | 'criadoEm' | 'criadoPor'>) => Promise<void> | void;
  onAddDespesa: (newDesp: Omit<Despesa, 'id' | 'criadoEm' | 'criadoPor'>) => Promise<any> | void;
  currentUser: User;
  currentFilial: Filial;
  transacoesBancarias?: TransacaoBancaria[];
  onUpdateTransacao?: (id: string, updates: Partial<TransacaoBancaria>) => Promise<void> | void;
  onSaveTransacoes?: (items: TransacaoBancaria[]) => Promise<void> | void;
}

export default function ConciliacaoBancaria({
  receitas,
  despesas,
  onAddReceita,
  onAddDespesa,
  currentUser,
  currentFilial,
  transacoesBancarias: propTransacoes,
  onUpdateTransacao,
  onSaveTransacoes
}: ConciliacaoBancariaProps) {
  const [transactions, setTransactions] = useState<TransacaoBancaria[]>(() => {
    if (Array.isArray(propTransacoes)) return propTransacoes;
    const saved = readSafeStorage<TransacaoBancaria[]>('st_transacoes_bancarias', Array.isArray);
    return saved.status === 'FOUND' ? saved.data : [];
  });

  React.useEffect(() => {
    if (Array.isArray(propTransacoes)) {
      setTransactions(propTransacoes);
    }
  }, [propTransacoes]);

  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'Entrada' | 'Saída'>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'Pendente' | 'Conciliado'>('all');

  const [, setMatchingResults] = useState<{ [key: string]: { matchedId: string; type: 'receita' | 'despesa' } | null }>({});

  const [quickFormTx, setQuickFormTx] = useState<TransacaoBancaria | null>(null);
  const [quickCategory, setQuickCategory] = useState('');
  const [launchError, setLaunchError] = useState<string | null>(null);
  const [submittingLaunch, setSubmittingLaunch] = useState(false);

  const formatCurrency = (val: number) => {
    return val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const suggestCategory = (desc: string, tipo: 'Entrada' | 'Saída'): string => {
    const text = desc.toLowerCase();
    if (tipo === 'Entrada') {
      if (text.includes('dizimo') || text.includes('dízimo')) return 'Dízimos';
      if (text.includes('oferta')) return 'Ofertas';
      if (text.includes('alçada') || text.includes('alcada')) return 'Oferta Alçada';
      if (text.includes('doacao') || text.includes('doação')) return 'Doações Especiais';
      if (text.includes('evento') || text.includes('festa') || text.includes('ingresso')) return 'Eventos';
      return 'Outras Receitas';
    }
    if (text.includes('aluguel') || text.includes('locacao')) return 'Aluguel';
    if (text.includes('energia') || text.includes('enel') || text.includes('coelba') || text.includes('luz')) return 'Energia';
    if (text.includes('agua') || text.includes('água') || text.includes('cagepa') || text.includes('saneamento')) return 'Água';
    if (text.includes('internet') || text.includes('telef') || text.includes('fibra') || text.includes('provedor')) return 'Internet';
    if (text.includes('ajuda') || text.includes('social') || text.includes('cesta') || text.includes('caridade')) return 'Ajuda Social';
    if (text.includes('manutencao') || text.includes('conserto') || text.includes('reparo')) return 'Manutenção';
    if (text.includes('obra') || text.includes('reforma') || text.includes('tinta') || text.includes('pedreiro')) return 'Obras';
    if (text.includes('santa ceia') || text.includes('pao') || text.includes('suco') || text.includes('ceia')) return 'Material de Santa Ceia';
    return 'Outras Despesas';
  };

  const parseOFX = (text: string): Omit<TransacaoBancaria, 'id'>[] => {
    const parsedList: Omit<TransacaoBancaria, 'id'>[] = [];
    const blocks = text.split(/<STMTTRN>/i);
    for (let i = 1; i < blocks.length; i++) {
      const block = blocks[i].split(/<\/STMTTRN>/i)[0];

      const getTagValue = (tag: string) => {
        const regex = new RegExp(`<${tag}>([^<\\n\\r]*)`, 'i');
        const match = block.match(regex);
        return match ? match[1].trim() : '';
      };

      const dtposted = getTagValue('DTPOSTED');
      const trnamtStr = getTagValue('TRNAMT');
      const memo = getTagValue('MEMO') || getTagValue('NAME') || 'Transação Bancária';

      if (trnamtStr) {
        const parsedVal = parseFloat(trnamtStr.replace(',', '.'));
        if (!isNaN(parsedVal)) {
          const valor = Math.abs(parsedVal);
          const tipo: 'Entrada' | 'Saída' = parsedVal >= 0 ? 'Entrada' : 'Saída';

          let data = new Date().toISOString().split('T')[0];
          if (dtposted && dtposted.length >= 8) {
            const year = dtposted.substring(0, 4);
            const month = dtposted.substring(4, 6);
            const day = dtposted.substring(6, 8);
            data = `${year}-${month}-${day}`;
          }

          parsedList.push({
            data,
            descricao: memo,
            valor,
            tipo,
            status: 'Pendente',
            categoriaSugerida: suggestCategory(memo, tipo)
          });
        }
      }
    }
    return parsedList;
  };

  const parseCSV = (text: string): Omit<TransacaoBancaria, 'id'>[] => {
    const parsedList: Omit<TransacaoBancaria, 'id'>[] = [];
    const lines = text.split(/\r?\n/);

    for (const line of lines) {
      if (!line.trim()) continue;
      const cols = line.split(/[,;]/);
      if (cols.length < 3) continue;

      if (line.toLowerCase().includes('data') || line.toLowerCase().includes('valor')) {
        continue;
      }

      const dateStr = cols[0].trim();
      const desc = cols[1].trim().replace(/^["']|["']$/g, '');
      const valStr = cols[2].trim().replace(/^["']|["']$/g, '');

      let data = new Date().toISOString().split('T')[0];
      if (dateStr.includes('/')) {
        const parts = dateStr.split('/');
        if (parts.length === 3) {
          data = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
        }
      } else if (dateStr.includes('-')) {
        data = dateStr;
      }

      const parsedVal = parseFloat(valStr.replace(/[R$\s]/g, '').replace(',', '.'));
      if (!isNaN(parsedVal)) {
        const valor = Math.abs(parsedVal);
        const tipo: 'Entrada' | 'Saída' = parsedVal >= 0 ? 'Entrada' : 'Saída';
        parsedList.push({
          data,
          descricao: desc,
          valor,
          tipo,
          status: 'Pendente',
          categoriaSugerida: suggestCategory(desc, tipo)
        });
      }
    }
    return parsedList;
  };

  const processFile = (file: File) => {
    setIsLoading(true);
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      try {
        let parsedTransactions: Omit<TransacaoBancaria, 'id'>[] = [];
        const ext = file.name.split('.').pop()?.toLowerCase();

        if (ext === 'ofx') {
          parsedTransactions = parseOFX(text);
        } else if (ext === 'csv') {
          parsedTransactions = parseCSV(text);
        }

        const newTxs: TransacaoBancaria[] = parsedTransactions.map((tx, idx) => ({
          ...tx,
          id: `tx_imported_${Date.now()}_${idx}`
        }));

        setTransactions(newTxs);
        writeSafeStorage('st_transacoes_bancarias', newTxs);
        if (onSaveTransacoes) {
          void onSaveTransacoes(newTxs);
        }
        setMatchingResults({});
      } catch (err) {
        console.error('Erro ao processar arquivo:', err);
      } finally {
        setIsLoading(false);
      }
    };
    reader.onerror = () => {
      setIsLoading(false);
    };
    reader.readAsText(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  const isEntradaTx = (tx: TransacaoBancaria) => tx.tipo === 'Entrada' || tx.tipo === 'CREDITO';
  const isConciliadoTx = (tx: TransacaoBancaria) => tx.status === 'Conciliado' || tx.conciliada === true;

  const checkMatching = (tx: TransacaoBancaria) => {
    if (isEntradaTx(tx)) {
      const match = receitas.find(r => {
        if (!isReceitaAtivaParaCalculo(r)) return false;
        if (r.filialId !== 'all' && r.filialId !== currentFilial.id && currentUser.role !== 'ADMIN') return false;
        const amtMatch = Math.abs(r.valor - tx.valor) < 0.01;
        const txDate = new Date(tx.data + 'T12:00:00');
        const rDate = new Date(r.data + 'T12:00:00');
        const daysDiff = Math.abs((txDate.getTime() - rDate.getTime()) / (1000 * 60 * 60 * 24));
        return amtMatch && daysDiff <= 4;
      });

      if (match) {
        const txDate = new Date(tx.data + 'T12:00:00');
        const rDate = new Date(match.data + 'T12:00:00');
        const daysDiff = Math.abs((txDate.getTime() - rDate.getTime()) / (1000 * 60 * 60 * 24));
        const score = daysDiff === 0 ? 100 : daysDiff <= 1 ? 95 : daysDiff <= 2 ? 85 : 65;
        return { id: match.id, desc: match.descricao, date: match.data, type: 'receita' as const, category: match.categoria, score };
      }
    } else {
      const match = despesas.find(d => {
        if (!isDespesaAtivaParaCalculo(d)) return false;
        if (d.filialId !== 'all' && d.filialId !== currentFilial.id && currentUser.role !== 'ADMIN') return false;
        const amtMatch = Math.abs(d.valor - tx.valor) < 0.01;
        const txDate = new Date(tx.data + 'T12:00:00');
        const dDate = new Date(d.data + 'T12:00:00');
        const daysDiff = Math.abs((txDate.getTime() - dDate.getTime()) / (1000 * 60 * 60 * 24));
        return amtMatch && daysDiff <= 4;
      });

      if (match) {
        const txDate = new Date(tx.data + 'T12:00:00');
        const dDate = new Date(match.data + 'T12:00:00');
        const daysDiff = Math.abs((txDate.getTime() - dDate.getTime()) / (1000 * 60 * 60 * 24));
        const score = daysDiff === 0 ? 100 : daysDiff <= 1 ? 95 : daysDiff <= 2 ? 85 : 65;
        return { id: match.id, desc: match.descricao, date: match.data, type: 'despesa' as const, category: match.categoria, score };
      }
    }
    return null;
  };

  const handleConciliationMatch = (txId: string, matchedId: string, type: 'receita' | 'despesa') => {
    setMatchingResults(prev => ({
      ...prev,
      [txId]: { matchedId, type }
    }));

    setTransactions(prev =>
      prev.map(t => (t.id === txId ? { ...t, status: 'Conciliado' as const, conciliada: true } : t))
    );

    if (onUpdateTransacao) {
      void onUpdateTransacao(txId, { status: 'Conciliado', conciliada: true });
    }
  };

  const [isAutoMatching, setIsAutoMatching] = useState(false);
  const [autoMatchStep, setAutoMatchStep] = useState('');

  const handleBatchAutoMatch = () => {
    setIsAutoMatching(true);
    setAutoMatchStep('Analisando registros do extrato bancário...');

    setTimeout(() => {
      setAutoMatchStep('Auditando conciliações com alto grau de confiança (>= 85%)...');

      setTimeout(() => {
        const updatedTxs = transactions.map(tx => {
          if (!isConciliadoTx(tx)) {
            const match = checkMatching(tx);
            if (match && match.score >= 85) {
              setMatchingResults(prev => ({
                ...prev,
                [tx.id]: { matchedId: match.id, type: match.type }
              }));
              return { ...tx, status: 'Conciliado' as const, conciliada: true };
            }
          }
          return tx;
        });

        setTransactions(updatedTxs);
        writeSafeStorage('st_transacoes_bancarias', updatedTxs);
        if (onSaveTransacoes) {
          void onSaveTransacoes(updatedTxs);
        }

        setIsAutoMatching(false);
        setAutoMatchStep('');
      }, 600);
    }, 600);
  };

  const openQuickLaunch = (tx: TransacaoBancaria) => {
    setQuickFormTx(tx);
    setQuickCategory(tx.categoriaSugerida || '');
    setLaunchError(null);
  };

  const handleQuickLaunchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickFormTx || submittingLaunch) return;

    setLaunchError(null);
    setSubmittingLaunch(true);

    try {
      const targetFilialId = currentUser.role === 'ADMIN' ? 'SEDE' : currentFilial.id;
      if (isEntradaTx(quickFormTx)) {
        await onAddReceita({
          data: quickFormTx.data,
          filialId: targetFilialId,
          categoria: (quickCategory as any) || 'Outras Receitas',
          descricao: `[Conciliado] ${quickFormTx.descricao}`,
          valor: quickFormTx.valor,
          formaPagamento: 'Transferência Bancária',
          meioFinanceiro: 'CONTA_BANCARIA',
          observacoes: 'Inserido via módulo de conciliação bancária.'
        });
      } else {
        await onAddDespesa({
          data: quickFormTx.data,
          filialId: targetFilialId,
          categoria: quickCategory || 'Outras Despesas',
          subcategoria: 'Conciliação Eletrônica',
          centroCusto: 'Operacional',
          descricao: `[Conciliado] ${quickFormTx.descricao}`,
          fornecedor: 'Extrato Bancário',
          valor: quickFormTx.valor,
          formaPagamento: 'Transferência Bancária',
          meioFinanceiro: 'CONTA_BANCARIA',
          responsavel: currentUser.name,
          observacoes: 'Despesa lançada via conciliação de extrato.'
        });
      }

      setTransactions(prev =>
        prev.map(t => (t.id === quickFormTx.id ? { ...t, status: 'Conciliado' as const, conciliada: true } : t))
      );

      if (onUpdateTransacao) {
        await onUpdateTransacao(quickFormTx.id, { status: 'Conciliado', conciliada: true, categoriaSugerida: quickCategory || undefined });
      }

      setQuickFormTx(null);
    } catch (err: any) {
      setLaunchError(err?.message || 'Operação bloqueada por regra de custódia ou competência fechada.');
    } finally {
      setSubmittingLaunch(false);
    }
  };

  const filteredTxs = transactions.filter(t => {
    const matchesSearch = t.descricao.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType =
      filterType === 'all' ||
      (filterType === 'Entrada' ? isEntradaTx(t) : !isEntradaTx(t));
    const matchesStatus =
      filterStatus === 'all' ||
      (filterStatus === 'Conciliado' ? isConciliadoTx(t) : !isConciliadoTx(t));
    return matchesSearch && matchesType && matchesStatus;
  });

  return (
    <div className="space-y-6" id="bank-reconciliation-container">
      <div>
        <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
          <RefreshCw className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
          Conciliação Bancária de Caixa
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Importe arquivos OFX de internet banking ou extratos CSV para auditar e vincular com lançamentos ativos.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 mb-1">Importar Extrato Bancário</h3>
            <p className="text-xs text-slate-400 mb-4">Suporta arquivos padrão .ofx ou .csv</p>

            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-200 ${
                isDragging
                  ? 'border-indigo-500 bg-indigo-50/20'
                  : fileName
                  ? 'border-indigo-500/50 bg-indigo-50/5'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-700'
              }`}
            >
              <input
                type="file"
                id="ofx-file-input"
                className="hidden"
                onChange={handleFileSelect}
                accept=".ofx,.csv"
              />
              <label htmlFor="ofx-file-input" className="cursor-pointer w-full h-full flex flex-col items-center justify-center">
                {isLoading ? (
                  <div className="flex flex-col items-center gap-2 text-indigo-600">
                    <RefreshCw className="h-8 w-8 animate-spin" />
                    <p className="text-xs font-bold">Processando e estruturando transações...</p>
                  </div>
                ) : fileName ? (
                  <div className="flex flex-col items-center gap-2 text-indigo-600 dark:text-indigo-400">
                    <FileText className="h-8 w-8" />
                    <p className="text-xs font-bold">{fileName}</p>
                    <span className="text-[10px] text-slate-400 underline">Clique para importar outro arquivo</span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2">
                    <UploadCloud className="h-8 w-8 text-slate-400" />
                    <p className="text-xs font-bold text-slate-600 dark:text-slate-300">Selecione ou arraste seu extrato bancário</p>
                    <p className="text-[10px] text-slate-400">Formatos recomendados: OFX ou CSV bancário</p>
                  </div>
                )}
              </label>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
            <span className="flex items-center gap-1">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              Cruzamento restrito a lançamentos contábeis ativos
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Status da Conciliação</h3>

          <div className="space-y-3.5">
            <div className="flex justify-between items-center pb-2 border-b border-slate-50 dark:border-slate-800">
              <span className="text-xs text-slate-500">Total de Transações</span>
              <span className="text-sm font-bold text-slate-800 dark:text-slate-100">{transactions.length}</span>
            </div>

            <div className="flex justify-between items-center pb-2 border-b border-slate-50 dark:border-slate-800">
              <span className="text-xs text-slate-500">Pendente de Vínculo</span>
              <span className="text-xs font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-600 px-2.5 py-0.5 rounded-full border border-amber-100 dark:border-amber-900/30">
                {transactions.filter(t => !isConciliadoTx(t)).length} pendentes
              </span>
            </div>

            <div className="flex justify-between items-center pb-2 border-b border-slate-50 dark:border-slate-800">
              <span className="text-xs text-slate-500">Conciliadas com o Caixa</span>
              <span className="text-xs font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 px-2.5 py-0.5 rounded-full border border-emerald-100 dark:border-emerald-900/30">
                {transactions.filter(t => isConciliadoTx(t)).length} integradas
              </span>
            </div>

            <div className="p-3 bg-indigo-50/40 dark:bg-indigo-950/15 rounded-xl border border-indigo-100/60 dark:border-indigo-900/30 text-[11px] text-slate-600 dark:text-slate-400">
              <span className="font-bold text-indigo-700 dark:text-indigo-400 block mb-0.5">Regra Contábil Aplicada</span>
              Lançamentos retificados, estornados ou cancelados são ignorados automaticamente na busca de correspondência.
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-col md:flex-row gap-3 items-center justify-between">
          <div className="relative w-full md:w-80">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Pesquisar transação bancária..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent pl-9 pr-3 py-2 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div className="flex flex-wrap gap-2 w-full md:w-auto items-center">
            {transactions.some(t => !isConciliadoTx(t) && checkMatching(t)) && (
              <button
                onClick={handleBatchAutoMatch}
                disabled={isAutoMatching}
                className="text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 px-3 py-2 rounded-xl shadow-sm flex items-center gap-1.5 transition-all duration-300 disabled:opacity-50"
                id="batch-autopilot-reconcile-btn"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isAutoMatching ? 'animate-spin' : ''}`} />
                {isAutoMatching ? 'Processando Lote...' : 'Piloto Automático (Auto-Match)'}
              </button>
            )}

            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as any)}
              className="text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2 text-slate-800 dark:text-slate-100"
            >
              <option value="all">Todas Operações</option>
              <option value="Entrada">Entradas (PIX/Depósitos)</option>
              <option value="Saída">Saídas (Custos/Tarifas)</option>
            </select>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as any)}
              className="text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2 text-slate-800 dark:text-slate-100"
            >
              <option value="all">Todos Status</option>
              <option value="Pendente">Pendentes</option>
              <option value="Conciliado">Conciliados</option>
            </select>
          </div>
        </div>

        {isAutoMatching && (
          <div className="p-4 bg-indigo-50/60 dark:bg-indigo-950/20 border-b border-indigo-100 dark:border-indigo-900/40 text-indigo-700 dark:text-indigo-400 flex items-center gap-3 animate-fade-in">
            <RefreshCw className="h-4 w-4 animate-spin text-indigo-600 dark:text-indigo-400" />
            <div className="flex-1">
              <p className="text-xs font-bold">Piloto Automático Ativo</p>
              <p className="text-[10px] text-slate-500 mt-0.5">{autoMatchStep}</p>
            </div>
            <span className="text-[9px] font-mono tracking-wider bg-indigo-100 dark:bg-indigo-950 px-2 py-0.5 rounded-md uppercase font-bold">
              Lote Ativo
            </span>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-950 text-slate-500 text-[10px] font-bold uppercase border-b border-slate-100 dark:border-slate-800">
                <th className="p-4">Data Extrato</th>
                <th className="p-4">Histórico Bancário</th>
                <th className="p-4 text-right">Valor</th>
                <th className="p-4">Cruzamento de Registros ({CONFIG_INSTITUCIONAL.razaoSocial})</th>
                <th className="p-4 text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredTxs.length > 0 ? (
                filteredTxs.map((tx) => {
                  const match = checkMatching(tx);
                  const isConciliated = isConciliadoTx(tx);
                  const isEntrada = isEntradaTx(tx);

                  return (
                    <tr
                      key={tx.id}
                      className={`hover:bg-slate-50/40 dark:hover:bg-slate-800/30 transition-colors ${
                        isConciliated ? 'bg-emerald-50/5 dark:bg-emerald-950/5' : ''
                      }`}
                    >
                      <td className="p-4 font-medium text-slate-600 dark:text-slate-400">
                        {new Date(tx.data + 'T12:00:00').toLocaleDateString('pt-BR')}
                      </td>
                      <td className="p-4">
                        <div className="flex items-center gap-2">
                          <div
                            className={`p-1.5 rounded-lg ${
                              isEntrada
                                ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600'
                                : 'bg-red-100 dark:bg-red-950/50 text-red-600'
                            }`}
                          >
                            {isEntrada ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownLeft className="h-3.5 w-3.5" />}
                          </div>
                          <div>
                            <p className="font-bold text-slate-800 dark:text-slate-200">{tx.descricao}</p>
                            <span className="text-[10px] text-slate-400">Sugerido: {tx.categoriaSugerida || 'Outros'}</span>
                          </div>
                        </div>
                      </td>
                      <td className={`p-4 text-right font-bold ${isEntrada ? 'text-emerald-600' : 'text-red-500'}`}>
                        {isEntrada ? '+' : '-'} {formatCurrency(tx.valor)}
                      </td>
                      <td className="p-4">
                        {isConciliated ? (
                          <span className="inline-flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-1 rounded-xl border border-emerald-150">
                            <Check className="h-3.5 w-3.5" /> Conciliado com Sucesso
                          </span>
                        ) : match ? (
                          <div className="space-y-1 bg-indigo-50/30 dark:bg-indigo-950/10 p-2.5 rounded-xl border border-indigo-100 dark:border-indigo-900/30">
                            <div className="flex items-center justify-between text-[10px] gap-2">
                              <span className="text-indigo-600 dark:text-indigo-400 font-bold uppercase">Registro Encontrado!</span>
                              <span
                                className={`px-1.5 py-0.5 rounded-md font-mono font-bold text-[9px] shrink-0 ${
                                  match.score >= 95
                                    ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400'
                                    : match.score >= 85
                                    ? 'bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400'
                                    : 'bg-amber-50 dark:bg-amber-950 text-amber-600 dark:text-amber-400'
                                }`}
                              >
                                Confiança: {match.score}%
                              </span>
                            </div>
                            <p className="font-semibold text-slate-700 dark:text-slate-300 mt-1">
                              {match.desc} ({match.category})
                            </p>
                            <p className="text-[9px] text-slate-400">
                              Registrado em {new Date(match.date + 'T12:00:00').toLocaleDateString('pt-BR')}
                            </p>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-slate-400 font-semibold italic">
                            <AlertCircle className="h-3.5 w-3.5" /> Nenhum lançamento correspondente
                          </span>
                        )}
                      </td>
                      <td className="p-4 text-right">
                        {isConciliated ? (
                          <span className="text-slate-400 text-xs font-semibold">Integrado</span>
                        ) : match ? (
                          <button
                            onClick={() => handleConciliationMatch(tx.id, match.id, match.type)}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 rounded-lg shadow-sm"
                          >
                            <Link2 className="h-3 w-3" />
                            Conciliar
                          </button>
                        ) : (
                          <button
                            onClick={() => openQuickLaunch(tx)}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-white bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 rounded-lg shadow-sm"
                          >
                            <Plus className="h-3 w-3" />
                            Lançar Novo
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-500">
                    Nenhuma transação encontrada no extrato importado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {quickFormTx && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in"
          id="quick-launch-modal"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl p-6 space-y-4">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Lançar Registro de Extrato</h3>
                <p className="text-[11px] text-slate-400">Criar uma receita ou despesa correspondente na Conta Bancária</p>
              </div>
              <button onClick={() => setQuickFormTx(null)} className="text-slate-400 hover:text-slate-600">
                <X className="h-4 w-4" />
              </button>
            </div>

            {launchError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{launchError}</span>
              </div>
            )}

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/40 text-[11px] space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Descrição Bancária:</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">{quickFormTx.descricao}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Data do Extrato:</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {new Date(quickFormTx.data + 'T12:00:00').toLocaleDateString('pt-BR')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Tipo de Fluxo:</span>
                <span className={`font-bold uppercase ${isEntradaTx(quickFormTx) ? 'text-emerald-600' : 'text-red-500'}`}>
                  {isEntradaTx(quickFormTx) ? 'Entrada' : 'Saída'}
                </span>
              </div>
              <div className="flex justify-between border-t pt-1.5 mt-1.5">
                <span className="font-bold text-slate-500">Valor Operação:</span>
                <span className="font-black text-slate-800 dark:text-white">{formatCurrency(quickFormTx.valor)}</span>
              </div>
            </div>

            <form onSubmit={handleQuickLaunchSubmit} className="space-y-4">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase">Definir Categoria Contábil</label>
                <select
                  required
                  value={quickCategory}
                  onChange={(e) => setQuickCategory(e.target.value)}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="">-- Selecione a Categoria --</option>
                  {isEntradaTx(quickFormTx) ? (
                    <>
                      <option value="Dízimos">Dízimos</option>
                      <option value="Ofertas">Ofertas</option>
                      <option value="Oferta Alçada">Oferta Alçada</option>
                      <option value="Doações Especiais">Doações Especiais</option>
                      <option value="Eventos">Eventos</option>
                      <option value="Outras Receitas">Outras Receitas</option>
                    </>
                  ) : (
                    <>
                      <option value="Aluguel">Aluguel</option>
                      <option value="Energia">Energia</option>
                      <option value="Água">Água</option>
                      <option value="Internet">Internet</option>
                      <option value="Ajuda Social">Ajuda Social</option>
                      <option value="Manutenção">Manutenção</option>
                      <option value="Obras">Obras / Reforma</option>
                      <option value="Material de Santa Ceia">Material de Santa Ceia</option>
                      <option value="Outras Despesas">Outras Despesas</option>
                    </>
                  )}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setQuickFormTx(null)}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submittingLaunch}
                  className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50 transition"
                >
                  {submittingLaunch ? 'Processando...' : 'Lançar e Conciliar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
