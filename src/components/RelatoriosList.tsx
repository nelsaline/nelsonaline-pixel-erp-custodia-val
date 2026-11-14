import React, { useState } from 'react';
import {
  Receita,
  Despesa,
  ContaPagar,
  Dizimista,
  User,
  Filial,
  Patrimonio,
  PrestacaoContas,
  AuditoriaLog,
  AberturaFinanceiraUnidade,
  TransferenciaCustodia
} from '../types';
import { FileSpreadsheet, Printer, Lock, Hash } from 'lucide-react';
import {
  calcularPosicaoFinanceiraSegregada,
  isCompetenciaFechada
} from '../utils/financeiroSegregado';
import { useCompetencia } from '../context/CompetenciaContext';
import { canAccessFilialData, canAccessTab } from '../lib/permissions';

interface RelatoriosListProps {
  receitas: Receita[];
  despesas: Despesa[];
  contasPagar: ContaPagar[];
  dizimistas: Dizimista[];
  currentUser: User;
  currentFilial: Filial;
  addAuditLog: (desc: string) => Promise<void>;
  closedMonths: string[];
  onSavePeriodoEncerramento: (p: string) => Promise<void>;
  patrimonios: Patrimonio[];
  prestacoes: PrestacaoContas[];
  aberturas?: AberturaFinanceiraUnidade[];
  transferenciasCustodia?: TransferenciaCustodia[];
  auditoriaLogs: AuditoriaLog[];
  filiais: Filial[];
}

export default function RelatoriosList({
  receitas,
  despesas,
  currentUser,
  currentFilial,
  addAuditLog,
  closedMonths,
  prestacoes,
  aberturas = [],
  transferenciasCustodia = [],
  filiais
}: RelatoriosListProps) {
  const { competenciaAtiva } = useCompetencia();
  const [selectedMes, setSelectedMes] = useState<string>(competenciaAtiva || '2026-11');
  const [selectedFilialId, setSelectedFilialId] = useState<string>(
    currentUser.filialId === 'SEDE' ? currentFilial.id : currentUser.filialId
  );

  const isSedeUser = currentUser.filialId === 'SEDE';
  const filialAlvoId = isSedeUser ? selectedFilialId : currentUser.filialId;
  const filialAlvo = filiais.find(f => f.id === filialAlvoId) || currentFilial;

  if (!canAccessTab(currentUser, 'relatorios') || !canAccessFilialData(currentUser, filialAlvoId)) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 border border-rose-200 dark:border-rose-900 text-center space-y-2">
        <Lock className="h-8 w-8 text-rose-500 mx-auto" />
        <h2 className="text-base font-black text-slate-900 dark:text-white">Acesso Negado aos Relatórios (RBAC)</h2>
        <p className="text-xs text-slate-500">
          Seu perfil ({currentUser.role}) está restrito aos relatórios autorizados da unidade {currentUser.filialId}.
        </p>
      </div>
    );
  }

  const posicao = calcularPosicaoFinanceiraSegregada({
    filialId: filialAlvoId,
    mesReferencia: selectedMes,
    receitas,
    despesas,
    aberturas,
    prestacoes,
    closedMonths,
    transferenciasInternas: transferenciasCustodia
  });

  const prestacaoMes = prestacoes.find(
    p => p.filialId === filialAlvoId && p.mesReferencia === selectedMes
  );
  const fechada = isCompetenciaFechada(selectedMes, filialAlvoId, closedMonths, prestacoes);

  const handlePrint = () => {
    window.print();
    addAuditLog(`Emitiu impressão do Balancete Financeiro (${filialAlvoId} • ${selectedMes}).`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <FileSpreadsheet className="h-6 w-6 text-blue-600" />
            Relatórios Financeiros & Balancete
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Demonstrativos mensais segregados da AD Brás Paraíba
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedMes}
            onChange={(e) => setSelectedMes(e.target.value)}
            className="text-xs font-bold p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
          >
            <option value="2026-12">Dezembro/2026</option>
            <option value="2026-11">Novembro/2026 (Ativa)</option>
            <option value="2026-10">Outubro/2026</option>
            <option value="2026-09">Setembro/2026</option>
          </select>

          {isSedeUser && (
            <select
              value={filialAlvoId}
              onChange={(e) => setSelectedFilialId(e.target.value)}
              className="text-xs font-bold p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              {filiais.map(f => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          )}

          <button
            onClick={handlePrint}
            className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center gap-2 cursor-pointer transition shadow-xs"
          >
            <Printer className="h-4 w-4" />
            <span>Imprimir / Salvar PDF</span>
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 border border-slate-200 dark:border-slate-800 shadow-md space-y-6 print:border-none print:shadow-none">
        <div className="text-center pb-6 border-b border-slate-200 dark:border-slate-800 space-y-1">
          <h2 className="text-lg font-black text-slate-900 dark:text-white uppercase tracking-wider">
            Igreja Evangélica Assembleia de Deus - AD Brás Paraíba
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Balancete Financeiro Segregado • {filialAlvo?.name || filialAlvoId} • Competência {selectedMes}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 ${
              fechada
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
            }`}>
              {fechada && <Lock className="h-3 w-3" />}
              {fechada ? 'Competência Homologada e Selada' : 'Competência Em Aberto'}
            </span>
            {posicao.bloqueioAbertura && (
              <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 inline-flex items-center gap-1">
                <Lock className="h-3 w-3" /> Abertura Bloqueada ({posicao.motivoBloqueio || 'CERTIFICADO_AUSENTE'})
              </span>
            )}
            {prestacaoMes?.hashIntegridade && (
              <span className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 inline-flex items-center gap-1">
                <Hash className="h-3 w-3" /> {prestacaoMes.hashIntegridade}
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-center">
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <span className="text-[10px] font-bold text-slate-500 uppercase block">Saldo Inicial ({posicao.origemSaldoInicial})</span>
            <span className="text-lg font-black text-slate-900 dark:text-white">R$ {posicao.saldoInicialTotal.toFixed(2)}</span>
            <span className="text-[10px] text-slate-400 block">Físico R$ {posicao.saldoInicialFisico.toFixed(2)} | Banco R$ {posicao.saldoInicialBanco.toFixed(2)}</span>
          </div>
          <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
            <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 uppercase block">Entradas Ativas</span>
            <span className="text-lg font-black text-emerald-600 dark:text-emerald-400">R$ {posicao.totalEntradasAtivas.toFixed(2)}</span>
            <span className="text-[10px] text-emerald-600/80 block">Físico R$ {posicao.entradasFisico.toFixed(2)} | Banco R$ {posicao.entradasBanco.toFixed(2)}</span>
          </div>
          <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800">
            <span className="text-[10px] font-bold text-rose-700 dark:text-rose-300 uppercase block">Saídas Ativas</span>
            <span className="text-lg font-black text-rose-600 dark:text-rose-400">R$ {posicao.totalSaidas.toFixed(2)}</span>
            <span className="text-[10px] text-rose-600/80 block">Físico R$ {posicao.saidasFisico.toFixed(2)} | Banco R$ {posicao.saidasBanco.toFixed(2)}</span>
          </div>
          <div className="p-4 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800">
            <span className="text-[10px] font-bold text-blue-700 dark:text-blue-300 uppercase block">Saldo Final Disponível</span>
            <span className="text-lg font-black text-blue-600 dark:text-blue-400">R$ {posicao.saldoTotalDisponivel.toFixed(2)}</span>
            <span className="text-[10px] text-blue-600/80 block">Físico R$ {posicao.saldoAtualFisico.toFixed(2)} | Banco R$ {posicao.saldoAtualBanco.toFixed(2)}</span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div>
            <span className="font-bold text-slate-600 dark:text-slate-400">Base Repasse (30%):</span>{' '}
            <strong className="text-slate-900 dark:text-white">R$ {posicao.baseCalculoRepasse.toFixed(2)}</strong>
            <span className="mx-2 text-slate-300">|</span>
            <span className="font-bold text-slate-600 dark:text-slate-400">Isentas (0%):</span>{' '}
            <strong className="text-slate-900 dark:text-white">R$ {posicao.receitasIsentasRepasse.toFixed(2)}</strong>
          </div>
          <div>
            <span className="font-bold text-slate-600 dark:text-slate-400">Repasse Bruto:</span>{' '}
            <strong className="text-slate-900 dark:text-white">R$ {posicao.repasseDevidoBruto.toFixed(2)}</strong>
            <span className="mx-2 text-slate-300">|</span>
            <span className="font-bold text-slate-600 dark:text-slate-400">Líquido Pendente:</span>{' '}
            <strong className="text-indigo-600 dark:text-indigo-400">R$ {posicao.repasseLiquidoAPagar.toFixed(2)}</strong>
          </div>
        </div>
      </div>
    </div>
  );
}
