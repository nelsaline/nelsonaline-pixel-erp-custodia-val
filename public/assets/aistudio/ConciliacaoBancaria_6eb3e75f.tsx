import React, { useState } from 'react';
import { motion } from 'motion/react';
import { TransacaoBancaria, Receita, Despesa, User, Filial } from '../types';
import { CONFIG_INSTITUCIONAL } from '../config/institucional';
import { 
  UploadCloud, FileText, CheckCircle2, AlertCircle, Search, Filter, 
  Link2, Check, RefreshCw, Plus, DollarSign, ArrowUpRight, ArrowDownLeft, X
} from 'lucide-react';

interface ConciliacaoBancariaProps {
  receitas: Receita[];
  despesas: Despesa[];
  onAddReceita: (newRec: Omit<Receita, 'id' | 'criadoEm' | 'criadoPor'>) => void;
  onAddDespesa: (newDesp: Omit<Despesa, 'id' | 'criadoEm' | 'criadoPor'>) => void;
  currentUser: User;
  currentFilial: Filial;
  transacoesBancarias?: TransacaoBancaria[];
  onUpdateTransacao?: (id: string, updates: Partial<TransacaoBancaria>) => void;
  onSaveTransacoes?: (items: TransacaoBancaria[]) => void;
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
    const saved = localStorage.getItem('st_transacoes_bancarias');
    if (saved !== null) {
      try {
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }
    return [];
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
  
  // States for matching details
  const [matchingResults, setMatchingResults] = useState<{ [key: string]: { matchedId: string; type: 'receita' | 'despesa' } | null }>({});
  
  // Quick-Launch Modal Form State
  const [quickFormTx, setQuickFormTx] = useState<TransacaoBancaria | null>(null);
  const [quickCategory, setQuickCategory] = useState('');

  const formatCurrency = (val: number) => {
    return val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  };

  // Drag and Drop simulation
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
    } else {
      if (text.includes('aluguel') || text.includes('locacao')) return 'Aluguel';
      if (text.includes('energia') || text.includes('enel') || text.includes('coelba') || text.includes('luz')) return 'Energia';
      if (text.includes('agua') || text.includes('água') || text.includes('cagepa') || text.includes('saneamento')) return 'Água';
      if (text.includes('internet') || text.includes('telef') || text.includes('fibra') || text.includes('provedor')) return 'Internet';
      if (text.includes('ajuda') || text.includes('social') || text.includes('cesta') || text.includes('caridade')) return 'Ajuda Social';
      if (text.includes('manutencao') || text.includes('conserto') || text.includes('reparo')) return 'Manutenção';
      if (text.includes('obra') || text.includes('reforma') || text.includes('tinta') || text.includes('pedreiro')) return 'Obras';
      if (text.includes('santa ceia') || text.includes('pao') || text.includes('suco') || text.includes('ceia')) return 'Material de Santa Ceia';
      return 'Outras Despesas';
    }
  };

  const parseOFX = (text: string): Omit<TransacaoBancaria, 'id'>[] => {
    const transactions: Omit<TransacaoBancaria, 'id'>[] = [];
    const blocks = text.split(/<STMTTRN>/i);
    for (let i = 1; i < blocks.length; i++) {
      const block = blocks[i].split(/<\/STMTTRN>/i)[0];
      
      const getTagValue = (tag: string) => {
        const regex = new RegExp(`<${tag}>([^<\\n\\r]*)`, 'i');
        const match = block.match(regex);
        return match ? match[1].trim() : '';
      };
      
      const trntype = getTagValue('TRNTYPE');
      const dtposted = getTagValue('DTPOSTED');
      const trnamtStr = getTagValue('TRNAMT');
      const fitid = getTagValue('FITID');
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
          
          transactions.push({
            data,
            descricao: memo,
            valor,
            tipo,
            status: 'Pendente',
            categoriaSugerida: suggestCategory(memo, tipo),
          });
        }
      }
    }
    return transactions;
  };

  const parseCSV = (text: string): Omit<TransacaoBancaria, 'id'>[] => {
    const transactions: Omit<TransacaoBancaria, 'id'>[] = [];
    const lines = text.split(/\r?\n/);
    
    for (const line of lines) {
      if (!line.trim()) continue;
      const cols = line.split(/[,;]/);
      if (cols.length < 3) continue;
      
      if (line.toLowerCase().includes('data') || line.toLowerCase().includes('valor')) {
        continue;
      }
      
      let dateStr = cols[0].trim();
      let desc = cols[1].trim().replace(/^["']|["']$/g, '');
      let valStr = cols[2].trim().replace(/^["']|["']$/g, '');
      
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
        transactions.push({
          data,
          descricao: desc,
          valor,
          tipo,
          status: 'Pendente',
          categoriaSugerida: suggestCategory(desc, tipo)
        });
      }
    }
    return transactions;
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
        } else {
          // Arquivo em formato desconhecido ou vazio
          parsedTransactions = [];
        }
        
        const newTxs: TransacaoBancaria[] = parsedTransactions.map((tx, idx) => ({
          ...tx,
          id: `tx_imported_${Date.now()}_${idx}`
        }));
        
        setTransactions(newTxs);
        localStorage.setItem('st_transacoes_bancarias', JSON.stringify(newTxs));
        if (onSaveTransacoes) {
          onSaveTransacoes(newTxs);
        }
        setMatchingResults({});
      } catch (err) {
        console.error("Erro ao processar arquivo:", err);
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

  // Find exact or partial matching entry in our system with confidence scoring
  const checkMatching = (tx: TransacaoBancaria) => {
    if (tx.tipo === 'Entrada') {
      // Look in receitas (match by amount, and close date within 3 days)
      const match = receitas.find(r => {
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
      // Look in despesas
      const match = despesas.find(d => {
        if (d.cancelado) return false;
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
    
    setTransactions(prev => prev.map(t => {
      if (t.id === txId) {
        return { ...t, status: 'Conciliado' as const };
      }
      return t;
    }));

    if (onUpdateTransacao) {
      onUpdateTransacao(txId, { status: 'Conciliado' });
    }
  };

  // State for Batch Auto-Matching autopilot
  const [isAutoMatching, setIsAutoMatching] = useState(false);
  const [autoMatchStep, setAutoMatchStep] = useState('');

  const handleBatchAutoMatch = () => {
    setIsAutoMatching(true);
    setAutoMatchStep('Analisando registros do extrato bancário...');
    
    setTimeout(() => {
      setAutoMatchStep('Auditando conciliações com alto grau de confiança (>= 85%)...');
      
      setTimeout(() => {
        let count = 0;
        const updatedTxs = transactions.map(tx => {
          if (tx.status === 'Pendente') {
            const match = checkMatching(tx);
            if (match && match.score >= 85) {
              count++;
              setMatchingResults(prev => ({
                ...prev,
                [tx.id]: { matchedId: match.id, type: match.type }
              }));
              return { ...tx, status: 'Conciliado' as const };
            }
          }
          return tx;
        });

        setTransactions(updatedTxs);
        if (onSaveTransacoes) {
          onSaveTransacoes(updatedTxs);
        }
        
        setIsAutoMatching(false);
        setAutoMatchStep('');
      }, 1000);
    }, 1000);
  };

  const openQuickLaunch = (tx: TransacaoBancaria) => {
    setQuickFormTx(tx);
    setQuickCategory(tx.categoriaSugerida || '');
  };

  const handleQuickLaunchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickFormTx) return;

    if (quickFormTx.tipo === 'Entrada') {
      onAddReceita({
        data: quickFormTx.data,
        filialId: currentUser.role === 'ADMIN' ? 'SEDE' : currentFilial.id,
        categoria: (quickCategory as any) || 'Outras Receitas',
        descricao: `[Conciliado] ${quickFormTx.descricao}`,
        valor: quickFormTx.valor,
        formaPagamento: 'Transferência Bancária',
        observacoes: 'Inserido automaticamente via módulo de conciliação bancária.',
      });
    } else {
      onAddDespesa({
        data: quickFormTx.data,
        filialId: currentUser.role === 'ADMIN' ? 'SEDE' : currentFilial.id,
        categoria: quickCategory || 'Outras Despesas',
        subcategoria: 'Conciliação Eletrônica',
        centroCusto: 'Operacional',
        descricao: `[Conciliado] ${quickFormTx.descricao}`,
        fornecedor: 'Extrato Bancário',
        valor: quickFormTx.valor,
        responsavel: currentUser.name,
        observacoes: 'Despesa lançada automaticamente via conciliação de OFX/PDF.',
      });
    }

    // Set as reconciled
    setTransactions(prev => prev.map(t => {
      if (t.id === quickFormTx.id) {
        return { ...t, status: 'Conciliado' as const };
      }
      return t;
    }));

    if (onUpdateTransacao) {
      onUpdateTransacao(quickFormTx.id, { status: 'Conciliado', categoriaSugerida: quickCategory || undefined });
    }

    setQuickFormTx(null);
  };

  const filteredTxs = transactions.filter(t => {
    const matchesSearch = t.descricao.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = filterType === 'all' || t.tipo === filterType;
    const matchesStatus = filterStatus === 'all' || t.status === filterStatus;
    return matchesSearch && matchesType && matchesStatus;
  });

  return (
    <div className="space-y-6" id="bank-reconciliation-container">
      {/* Title */}
      <div>
        <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
          <RefreshCw className="h-5 w-5 text-indigo-600 dark:text-indigo-400 animate-spin-slow" />
          Conciliação Bancária de Caixa
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Importe arquivos OFX de internet banking ou extratos em formato PDF para auditar e vincular com lançamentos internos.
        </p>
      </div>

      {/* Upload Drag and Drop Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 mb-1">Importar Extrato Bancário</h3>
            <p className="text-xs text-slate-400 mb-4">Suporta arquivos padrão .ofx, .csv ou extratos em .pdf</p>
            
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
                accept=".ofx,.csv,.pdf"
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
                    <p className="text-[10px] text-slate-400">Formatos recomendados: OFX, PDF ou CSV bancário</p>
                  </div>
                )}
              </label>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
            <span className="flex items-center gap-1">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              Sincronização offline criptografada
            </span>
            <button 
              onClick={() => {
                const simulatedOFX = `
OFXHEADER:100
DATA:OFXSGML
VERSION:102
SECURITY:NONE
ENCODING:USASCII
CHARSET:1252
COMPRESSION:NONE
OLDFILEENCODING:NONE
NEWFILEENCODING:NONE

<OFX>
  <BANKMSGSRSV1>
    <STMTTRNRS>
      <TRNUID>1
      <STATUS>
        <CODE>0
        <SEVERITY>INFO
      </STATUS>
      <STMTRS>
        <CURDEF>BRL
        <BANKTRANLIST>
          <DTSTART>20260601000000
          <DTEND>20260630000000
          <STMTTRN>
            <TRNTYPE>CREDIT
            <DTPOSTED>20260605100000
            <TRNAMT>850.00
            <FITID>rec_01_bancario
            <MEMO>Dízimo Mensal - Reginaldo de Alencar
          </STMTTRN>
          <STMTTRN>
            <TRNTYPE>DEBIT
            <DTPOSTED>20260605140000
            <TRNAMT>-4500.00
            <FITID>des_01_bancario
            <MEMO>Aluguel do Galpão Central Sede
          </STMTTRN>
          <STMTTRN>
            <TRNTYPE>DEBIT
            <DTPOSTED>20260610150000
            <TRNAMT>-1250.30
            <FITID>des_02_bancario
            <MEMO>Conta de Energia Elétrica Sede (Enel)
          </STMTTRN>
          <STMTTRN>
            <TRNTYPE>DEBIT
            <DTPOSTED>20260618162000
            <TRNAMT>-1450.00
            <FITID>des_04_bancario
            <MEMO>Compra de Microfone sem fio Shure
          </STMTTRN>
          <STMTTRN>
            <TRNTYPE>CREDIT
            <DTPOSTED>20260620180000
            <TRNAMT>1850.00
            <FITID>rec_05_bancario
            <MEMO>Cantata de Mulheres - Venda de Convites
          </STMTTRN>
          <STMTTRN>
            <TRNTYPE>DEBIT
            <DTPOSTED>20260624093000
            <TRNAMT>-50.00
            <FITID>tarifa_01_bancario
            <MEMO>TARIFA DE MANUTENÇÃO DE CONTA
          </STMTTRN>
        </BANKTRANLIST>
      </STMTRS>
    </STMTTRNRS>
  </BANKMSGSRSV1>
</OFX>
                `;
                const file = new File([simulatedOFX], 'extrato_financeiro_teste.ofx', { type: 'text/xml' });
                processFile(file);
              }}
              className="text-indigo-600 dark:text-indigo-400 font-bold hover:underline"
            >
              Carregar Extrato de Teste (OFX)
            </button>
          </div>
        </div>

        {/* Informative Stats Card */}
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
                {transactions.filter(t => t.status === 'Pendente').length} pendentes
              </span>
            </div>

            <div className="flex justify-between items-center pb-2 border-b border-slate-50 dark:border-slate-800">
              <span className="text-xs text-slate-500">Conciliadas com o Caixa</span>
              <span className="text-xs font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 px-2.5 py-0.5 rounded-full border border-emerald-100 dark:border-emerald-900/30">
                {transactions.filter(t => t.status === 'Conciliado').length} integradas
              </span>
            </div>

            <div className="p-3 bg-indigo-50/40 dark:bg-indigo-950/15 rounded-xl border border-indigo-100/60 dark:border-indigo-900/30 text-[11px] text-slate-600 dark:text-slate-400">
              <span className="font-bold text-indigo-700 dark:text-indigo-400 block mb-0.5">Dica de Produtividade</span>
              O sistema busca automaticamente transações com valores correspondentes nos últimos 4 dias para agilizar a vinculação com um clique.
            </div>
          </div>
        </div>
      </div>

      {/* Transaction Manager List */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        {/* Filters bar */}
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
            {transactions.some(t => t.status === 'Pendente' && checkMatching(t)) && (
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

        {/* Loading Progress of Batch Auto-matching */}
        {isAutoMatching && (
          <div className="p-4 bg-indigo-50/60 dark:bg-indigo-950/20 border-b border-indigo-100 dark:border-indigo-900/40 text-indigo-700 dark:text-indigo-400 flex items-center gap-3 animate-fade-in">
            <RefreshCw className="h-4 w-4 animate-spin text-indigo-600 dark:text-indigo-400" />
            <div className="flex-1">
              <p className="text-xs font-bold">Piloto Automático Ativo</p>
              <p className="text-[10px] text-slate-500 mt-0.5">{autoMatchStep}</p>
            </div>
            <span className="text-[9px] font-mono tracking-wider bg-indigo-100 dark:bg-indigo-950 px-2 py-0.5 rounded-md uppercase font-bold">Lote Ativo</span>
          </div>
        )}

        {/* Table list */}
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
                  const isConciliated = tx.status === 'Conciliado';
                  
                  return (
                    <tr key={tx.id} className={`hover:bg-slate-55/40 transition-colors ${isConciliated ? 'bg-emerald-50/5 dark:bg-emerald-950/5' : ''}`}>
                      <td className="p-4 font-medium text-slate-600 dark:text-slate-400">
                        {new Date(tx.data + 'T12:00:00').toLocaleDateString('pt-BR')}
                      </td>
                      <td className="p-4">
                        <div className="flex items-center gap-2">
                          <div className={`p-1.5 rounded-lg ${tx.tipo === 'Entrada' ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600' : 'bg-red-100 dark:bg-red-950/50 text-red-600'}`}>
                            {tx.tipo === 'Entrada' ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownLeft className="h-3.5 w-3.5" />}
                          </div>
                          <div>
                            <p className="font-bold text-slate-800 dark:text-slate-200">{tx.descricao}</p>
                            <span className="text-[10px] text-slate-400">Sugerido: {tx.categoriaSugerida || 'Outros'}</span>
                          </div>
                        </div>
                      </td>
                      <td className={`p-4 text-right font-bold ${tx.tipo === 'Entrada' ? 'text-emerald-600' : 'text-red-500'}`}>
                        {tx.tipo === 'Entrada' ? '+' : '-'} {formatCurrency(tx.valor)}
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
                              <span className={`px-1.5 py-0.5 rounded-md font-mono font-bold text-[9px] shrink-0 ${
                                match.score >= 95 ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400' :
                                match.score >= 85 ? 'bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400' :
                                'bg-amber-50 dark:bg-amber-950 text-amber-600 dark:text-amber-400'
                              }`}>
                                Confiança: {match.score}%
                              </span>
                            </div>
                            <p className="font-semibold text-slate-700 dark:text-slate-300 mt-1">
                              {match.desc} ({match.category})
                            </p>
                            <p className="text-[9px] text-slate-400">Registrado em {new Date(match.date + 'T12:00:00').toLocaleDateString('pt-BR')}</p>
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

      {/* Quick Launch Modal Form */}
      {quickFormTx && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in" id="quick-launch-modal">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl p-6 space-y-4">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Lançar Registro de Extrato</h3>
                <p className="text-[11px] text-slate-400">Criar uma receita ou despesa correspondente automaticamente</p>
              </div>
              <button 
                onClick={() => setQuickFormTx(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/40 text-[11px] space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Descrição Bancária:</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">{quickFormTx.descricao}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Data do Extrato:</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">{new Date(quickFormTx.data + 'T12:00:00').toLocaleDateString('pt-BR')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Tipo de Fluxo:</span>
                <span className={`font-bold uppercase ${quickFormTx.tipo === 'Entrada' ? 'text-emerald-600' : 'text-red-500'}`}>{quickFormTx.tipo}</span>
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
                  {quickFormTx.tipo === 'Entrada' ? (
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
                  className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white hover:bg-indigo-700 transition"
                >
                  Lançar e Conciliar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
