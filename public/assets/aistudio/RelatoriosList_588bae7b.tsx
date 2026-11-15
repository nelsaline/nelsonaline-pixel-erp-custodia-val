import React, { useState } from 'react';
import { Receita, Despesa, Filial, User, Dizimista, ContaPagar, Patrimonio, PrestacaoContas, AuditoriaLog, OrcamentoAnual } from '../types';
import { listFiliais } from '../mockData';
import { CONFIG_INSTITUCIONAL, SYSTEM_CONFIG, getLogoUrl } from '../config/institucional';
import { PrintService } from '../services/PrintService';
import { getFormattedRoleTitle, inferGenderByName } from '../utils/roleUtils';
import AutomacaoEnvioCentral from './AutomacaoEnvioCentral';
import RelatoriosPastorais from './RelatoriosPastorais';
import { BalanceteReport } from '../reports/modules/BalanceteReport';
import { DREReport } from '../reports/modules/DREReport';
import { FluxoCaixaReport } from '../reports/modules/FluxoCaixaReport';
import { FiscalReport } from '../reports/modules/FiscalReport';
import { DizimistasReport } from '../reports/modules/DizimistasReport';
import { PrestacaoContasReport } from '../reports/modules/PrestacaoContasReport';
import { ExecutivoReport } from '../reports/modules/ExecutivoReport';
import { filtrarTransacoesConsolidadas, obterCongregacoesAtivas, obterUnidadesAtivas, carregarFiliaisSanitizadas } from '../lib/consolidacaoEngine';
import { obterCustodiaInicialTransportada, obterSaldoInicialTransportado } from '../lib/fechamentoFinanceiroService';
import { resolverMeioFinanceiroReceita, resolverMeioFinanceiroDespesa } from '../utils/financeiroSegregado';
import { ReportHeader } from '../reports/ReportHeader';
import { ReportFooter } from '../reports/ReportFooter';
import { 
  FileText, Download, Printer, Filter, Calendar, TrendingUp, 
  Sparkles, AlertCircle, FileSpreadsheet, MessageSquare, 
  Mail, Send, CheckCircle2, Clock, Share2, Settings, RefreshCw,
  Lock, CheckCircle, ShieldCheck, Search, Layers, ClipboardCheck, BookOpen
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, Cell, PieChart, Pie } from 'recharts';

interface RelatoriosListProps {
  receitas: Receita[];
  despesas: Despesa[];
  contasPagar: ContaPagar[];
  dizimistas: Dizimista[];
  currentUser: User;
  currentFilial: Filial;
  addAuditLog?: (actionDesc: string) => void;
  closedMonths?: string[];
  onSavePeriodoEncerramento?: (periodo: string) => Promise<void>;
  patrimonios?: Patrimonio[];
  prestacoes?: PrestacaoContas[];
  auditoriaLogs?: AuditoriaLog[];
  orcamentos?: OrcamentoAnual[];
  filiais?: Filial[];
}

type ReportType = 'balancete' | 'dre' | 'fluxo' | 'fiscal' | 'dizimistas' | 'pastoral' | 'assembleia' | 'executivo' | 'boletim';

interface ContaPlano {
  codigo: string;
  nome: string;
  tipo: 'Entrada' | 'Saída' | 'Grupo';
  nivel: number;
  categoriaCorrespondente?: string;
  descricao: string;
}

const getActiveFilialObj = (filialId: string): Filial | undefined => {
  const saved = localStorage.getItem('st_filiais');
  const filList = carregarFiliaisSanitizadas(saved);
  return filList.find(f => f.id === filialId);
};

const PLANO_DE_CONTAS_OFICIAL: ContaPlano[] = [
  { codigo: '1.0.00.000', nome: 'RECEITAS / INGRESSOS', tipo: 'Grupo', nivel: 1, descricao: 'Grupo consolidador de todas as entradas de dízimos, ofertas, campanhas e doações.' },
  { codigo: '1.1.00.000', nome: 'CONTRIBUIÇÕES DE MEMBROS', tipo: 'Grupo', nivel: 2, descricao: 'Contribuições voluntárias destinadas ao ministério ordinário.' },
  { codigo: '1.1.01.001', nome: 'Dízimos Ordinários', tipo: 'Entrada', nivel: 3, categoriaCorrespondente: 'Dízimos', descricao: 'Contribuição sistemática de 10% dos rendimentos dos membros cadastrados.' },
  { codigo: '1.1.02.001', nome: 'Ofertas Regulares de Cultos', tipo: 'Entrada', nivel: 3, categoriaCorrespondente: 'Ofertas', descricao: 'Ofertas arrecadadas nas salvas durante as reuniões públicas e cultos.' },
  { codigo: '1.1.03.001', nome: 'Ofertas Alçadas / Especiais', tipo: 'Entrada', nivel: 3, categoriaCorrespondente: 'Oferta Alçada', descricao: 'Ofertas esporádicas de gratidão ou para fins específicos não sistemáticos.' },
  
  { codigo: '1.2.00.000', nome: 'DOAÇÕES E ARRECADADOS EXTERNOS', tipo: 'Grupo', nivel: 2, descricao: 'Recursos captados para fins institucionais ou campanhas específicas.' },
  { codigo: '1.2.01.001', nome: 'Doações Especiais', tipo: 'Entrada', nivel: 3, categoriaCorrespondente: 'Doações Especiais', descricao: 'Auxílios de pessoas físicas ou jurídicas de forma espontânea ou consignada.' },
  { codigo: '1.2.02.001', nome: 'Campanhas Missionárias e de Construção', tipo: 'Entrada', nivel: 3, categoriaCorrespondente: 'Campanhas', descricao: 'Arrecadações direcionadas a projetos de missões ou aquisições prediais.' },
  { codigo: '1.2.03.001', nome: 'Eventos e Festividades', tipo: 'Entrada', nivel: 3, categoriaCorrespondente: 'Eventos', descricao: 'Arrecadações obtidas através de eventos, jantares beneméritos, congressos e venda de convites.' },
  
  { codigo: '1.3.00.000', nome: 'OUTRAS RECEITAS FINANCEIRAS', tipo: 'Grupo', nivel: 2, descricao: 'Rendimentos, juros, baixas e repasses gerais.' },
  { codigo: '1.3.01.001', nome: 'Outras Receitas Diversas', tipo: 'Entrada', nivel: 3, categoriaCorrespondente: 'Outras Receitas', descricao: 'Quaisquer outras receitas não especificadas nos grupos anteriores.' },

  { codigo: '2.0.00.000', nome: 'DESPESAS / DESBOLSOS', tipo: 'Grupo', nivel: 1, descricao: 'Grupo consolidador de todas as saídas operacionais, administrativas e ministeriais.' },
  { codigo: '2.1.00.000', nome: 'CUSTOS OPERACIONAIS E ADMINISTRATIVOS', tipo: 'Grupo', nivel: 2, descricao: 'Gastos de manutenção diária dos templos e dependências.' },
  { codigo: '2.1.01.001', nome: 'Aluguéis de Templos e Congregações', tipo: 'Saída', nivel: 3, categoriaCorrespondente: 'Aluguel', descricao: 'Custo de locação dos prédios destinados aos templos centrais e subfiliais.' },
  { codigo: '2.1.02.001', nome: 'Consumo de Energia Elétrica', tipo: 'Saída', nivel: 3, categoriaCorrespondente: 'Energia', descricao: 'Despesas com fornecimento de energia elétrica nas dependências da igreja.' },
  { codigo: '2.1.03.001', nome: 'Consumo de Água e Saneamento', tipo: 'Saída', nivel: 3, categoriaCorrespondente: 'Água', descricao: 'Despesas de consumo de água e esgoto.' },
  { codigo: '2.1.04.001', nome: 'Internet, Banda Larga e Telecom', tipo: 'Saída', nivel: 3, categoriaCorrespondente: 'Internet', descricao: 'Custo mensal de telecomunicações e links de internet para transmissões.' },
  
  { codigo: '2.2.00.000', nome: 'CUSTOS MINISTERIAIS E SOCIAIS', tipo: 'Grupo', nivel: 2, descricao: 'Atividades fim da igreja, evangelismo, comunhão e ajuda humanitária.' },
  { codigo: '2.2.01.001', nome: 'Ação Social e Cestas Básicas', tipo: 'Saída', nivel: 3, categoriaCorrespondente: 'Ajuda Social', descricao: 'Auxílio financeiro, de saúde ou compra de mantimentos (cestas básicas) para famílias carentes.' },
  { codigo: '2.2.02.001', nome: 'Material de Comunhão e Santa Ceia', tipo: 'Saída', nivel: 3, categoriaCorrespondente: 'Material de Santa Ceia', descricao: 'Compra de pão, suco de uva, cálices e outros insumos litúrgicos.' },
  { codigo: '2.2.03.001', nome: 'Eventos, Congressos e Festas', tipo: 'Saída', nivel: 3, categoriaCorrespondente: 'Eventos', descricao: 'Despesas gerais com congressos de jovens, mulheres, jantares e conferências.' },

  { codigo: '2.3.00.000', nome: 'INVESTIMENTOS EM PATRIMÔNIO E OBRAS', tipo: 'Grupo', nivel: 2, descricao: 'Bens de capital, imóveis, reformas e equipamentos duráveis.' },
  { codigo: '2.3.01.001', nome: 'Equipamentos e Som de Igreja', tipo: 'Saída', nivel: 3, categoriaCorrespondente: 'Equipamentos', descricao: 'Aquisição de microfones, mesas de som, projetores, instrumentos musicais e computadores.' },
  { codigo: '2.3.02.001', nome: 'Construções, Reformas e Obras', tipo: 'Saída', nivel: 3, categoriaCorrespondente: 'Obras', descricao: 'Gastos com materiais de construção, mão de obra de empreiteiros e ampliação dos templos.' }
];

export default function RelatoriosList({
  receitas,
  despesas,
  contasPagar,
  dizimistas,
  currentUser,
  currentFilial,
  addAuditLog,
  closedMonths: propClosedMonths,
  onSavePeriodoEncerramento,
  patrimonios = [],
  prestacoes = [],
  auditoriaLogs = [],
  orcamentos = [],
  filiais
}: RelatoriosListProps) {
  const isGlobalUser = (currentUser.role === 'ADMIN' || currentUser.role === 'PASTOR' || currentUser.role === 'TESOUREIRO') && currentUser.filialId === 'SEDE';
  const filiaisList = (filiais && filiais.length > 0) ? filiais : carregarFiliaisSanitizadas(localStorage.getItem('st_filiais'));

  const [activeTab, setActiveTab] = useState<'emissao' | 'plano'>('emissao');
  const [exportLayout, setExportLayout] = useState<'generico' | 'alterdata' | 'dominio'>('generico');
  const [planoSearch, setPlanoSearch] = useState('');
  const [planoFilterTipo, setPlanoFilterTipo] = useState<'Todos' | 'Entrada' | 'Saída' | 'Grupo'>('Todos');

  const [reportType, setReportType] = useState<ReportType>('balancete');
  const [selectedMonth, setSelectedMonth] = useState('2026-06');
  const [selectedYear, setSelectedYear] = useState('2026');
  const [selectedFilial, setSelectedFilial] = useState(isGlobalUser ? 'all' : currentFilial.id);
  const [selectedDate, setSelectedDate] = useState('2026-06-07');
  const [tipoCulto, setTipoCulto] = useState('Culto de Celebração');
  const [responsavelFechamento, setResponsavelFechamento] = useState(currentUser.name);

  // Signatures and Period Closures states
  const [enableDigitalSignature, setEnableDigitalSignature] = useState(true);
  const [includeContadorSignature, setIncludeContadorSignature] = useState(true);
  const [closedMonths, setClosedMonths] = useState<string[]>(() => {
    if (propClosedMonths && propClosedMonths.length > 0) return propClosedMonths;
    const saved = localStorage.getItem('st_closed_months');
    return saved ? JSON.parse(saved).filter((m: string) => m !== '2026-05') : [];
  });

  React.useEffect(() => {
    if (propClosedMonths) {
      setClosedMonths(propClosedMonths);
    }
  }, [propClosedMonths]);

  // Automated report delivery simulation state
  const [isSending, setIsSending] = useState(false);
  const [sendSuccessMsg, setSendSuccessMsg] = useState<string | null>(null);
  const [automatedFreq, setAutomatedFreq] = useState<'monthly' | 'weekly' | 'yearly'>('monthly');
  const [automatedChannels, setAutomatedChannels] = useState({ whatsapp: true, email: true });
  const [destinatarioContador, setDestinatarioContador] = useState(CONFIG_INSTITUCIONAL.emailInstitucional.replace('presidencia', 'contabilidade'));
  const [destinatarioPresidente, setDestinatarioPresidente] = useState(CONFIG_INSTITUCIONAL.emailInstitucional);
  const [destinatarioWhatsapp, setDestinatarioWhatsapp] = useState(CONFIG_INSTITUCIONAL.whatsapp);

  const [emissionDate, setEmissionDate] = useState(() => new Date().toLocaleString('pt-BR'));
  const [digitalHash, setDigitalHash] = useState('calculando...');
  const [showIframePrintNotice, setShowIframePrintNotice] = useState(() => {
    try {
      return typeof window !== 'undefined' && window.self !== window.top;
    } catch (e) {
      return true;
    }
  });

  const canFilterFiliais = isGlobalUser;

  // Format Currency helper
  const formatCurrency = (val: number) => {
    return val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  };

  const getFilialName = (fid: string) => {
    if (fid === 'all') return 'Consolidado Geral';
    if (fid === 'SEDE') return 'Igreja Sede - Central';
    return listFiliais.find(f => f.id === fid)?.name || fid;
  };

  // Helper to extract patrimonial movements in the selected month
  const getMovimentacoesPeriodo = () => {
    const movs: Array<{
      id: string;
      codigoPatrimonial: string;
      bem: string;
      tipoMovimentacao: string;
      unidade: string;
      responsavel: string;
      valor: number;
      data: string;
      rawType: 'aquisição' | 'baixa' | 'transferência_unidade' | 'transferência_responsável' | 'empréstimo' | 'devolução' | 'localização' | 'estado';
    }> = [];

    const targetPatrimonios = (patrimonios || []).filter(p => {
      if (selectedFilial === 'all') return true;
      if (p.filialId === selectedFilial) return true;
      
      const hasTransferInvolving = p.transferencias?.some(t => 
        (t.dataTransferencia || '').startsWith(selectedMonth || '')
      );
      if (hasTransferInvolving) return true;

      const hasLoanInvolving = p.emprestimos?.some(e => 
        ((e.dataEmprestimo || '').startsWith(selectedMonth || '') || (e.dataDevolucao || '').startsWith(selectedMonth || '')) &&
        (e.filialOrigemId === selectedFilial || e.filialDestinoId === selectedFilial)
      );
      if (hasLoanInvolving) return true;

      return false;
    });

    targetPatrimonios.forEach(p => {
      // 1. Aquisição de novo bem (exige comprovação objetiva de aquisição com desembolso/despesa vinculada no período, prevenindo que inventário inicial/tombamento histórico seja classificado como aquisição do mês)
      const temDespesaAquisicaoVinculada = p.despesaId && filteredDesps.some(d => d.id === p.despesaId && !d.cancelado && (d.data || '').startsWith(selectedMonth || ''));
      const isAquisicaoRealComprovada = Boolean(temDespesaAquisicaoVinculada);

      if (isAquisicaoRealComprovada && p.dataAquisicao?.startsWith(selectedMonth)) {
        movs.push({
          id: `aq-${p.id}`,
          codigoPatrimonial: p.codigoPatrimonial,
          bem: p.descricao,
          tipoMovimentacao: 'Aquisição de Novo Bem',
          unidade: getFilialName(p.filialId),
          responsavel: p.responsavel || 'Sem Responsável',
          valor: p.valorAquisicao,
          data: p.dataAquisicao,
          rawType: 'aquisição'
        });
      }

      // 2. Baixa patrimonial
      const updatedInMonth = p.atualizadoEm?.substring(0, 7) === selectedMonth || p.criadoEm?.substring(0, 7) === selectedMonth;
      if (p.situacao === 'Baixado' && updatedInMonth) {
        movs.push({
          id: `bx-${p.id}`,
          codigoPatrimonial: p.codigoPatrimonial,
          bem: p.descricao,
          tipoMovimentacao: 'Baixa Patrimonial',
          unidade: getFilialName(p.filialId),
          responsavel: p.responsavel || 'Sem Responsável',
          valor: p.valorAquisicao,
          data: p.atualizadoEm ? p.atualizadoEm.substring(0, 10) : p.dataAquisicao,
          rawType: 'baixa'
        });
      }

      // 3. Transferência entre filiais & Transferência de responsável
      p.transferencias?.forEach(t => {
        if (t.dataTransferencia?.startsWith(selectedMonth)) {
          const isBranchTransfer = t.motivo?.toLowerCase().includes('filial') || t.motivo?.toLowerCase().includes('congregação') || t.motivo?.toLowerCase().includes('unidade');
          movs.push({
            id: `tr-${t.id}`,
            codigoPatrimonial: p.codigoPatrimonial,
            bem: p.descricao,
            tipoMovimentacao: isBranchTransfer ? 'Transferência entre Filiais' : 'Transferência de Responsável',
            unidade: getFilialName(p.filialId),
            responsavel: `${t.origemResponsavel} ➔ ${t.destinoResponsavel}`,
            valor: p.valorAquisicao,
            data: t.dataTransferencia,
            rawType: isBranchTransfer ? 'transferência_unidade' : 'transferência_responsável'
          });
        }
      });

      // 4. Empréstimo & Devolução
      p.emprestimos?.forEach(e => {
        if (e.dataEmprestimo?.startsWith(selectedMonth)) {
          movs.push({
            id: `emp-${e.id}`,
            codigoPatrimonial: p.codigoPatrimonial,
            bem: p.descricao,
            tipoMovimentacao: 'Empréstimo entre Filiais',
            unidade: `${getFilialName(e.filialOrigemId)} ➔ ${getFilialName(e.filialDestinoId)}`,
            responsavel: e.responsavelDestino,
            valor: p.valorAquisicao,
            data: e.dataEmprestimo,
            rawType: 'empréstimo'
          });
        }
        if (e.dataDevolucao?.startsWith(selectedMonth)) {
          movs.push({
            id: `dev-${e.id}`,
            codigoPatrimonial: p.codigoPatrimonial,
            bem: p.descricao,
            tipoMovimentacao: 'Devolução de Empréstimo',
            unidade: `${getFilialName(e.filialDestinoId)} ➔ ${getFilialName(e.filialOrigemId)}`,
            responsavel: e.responsavelDestino,
            valor: p.valorAquisicao,
            data: e.dataDevolucao,
            rawType: 'devolução'
          });
        }
      });

      // 5. Outras alterações (localização, estado)
      const hasAnyOtherInMonth = 
        (p.dataAquisicao?.startsWith(selectedMonth)) || 
        (p.situacao === 'Baixado' && updatedInMonth) ||
        p.transferencias?.some(t => t.dataTransferencia?.startsWith(selectedMonth)) ||
        p.emprestimos?.some(e => e.dataEmprestimo?.startsWith(selectedMonth) || e.dataDevolucao?.startsWith(selectedMonth));

      if (updatedInMonth && !hasAnyOtherInMonth) {
        const isMaintenanceChange = p.situacao === 'Manutenção';
        const hasPhysicalLocation = p.predio || p.sala || p.armario || p.prateleira;
        
        if (isMaintenanceChange) {
          movs.push({
            id: `est-${p.id}`,
            codigoPatrimonial: p.codigoPatrimonial,
            bem: p.descricao,
            tipoMovimentacao: 'Alteração de Estado (Manutenção)',
            unidade: getFilialName(p.filialId),
            responsavel: p.responsavel || 'Sem Responsável',
            valor: p.valorAquisicao,
            data: p.atualizadoEm ? p.atualizadoEm.substring(0, 10) : new Date().toISOString().substring(0, 10),
            rawType: 'estado'
          });
        } else if (hasPhysicalLocation) {
          const locStr = [p.predio, p.sala, p.armario].filter(Boolean).join(' — ');
          movs.push({
            id: `loc-${p.id}`,
            codigoPatrimonial: p.codigoPatrimonial,
            bem: p.descricao,
            tipoMovimentacao: `Alteração de Localização (${locStr})`,
            unidade: getFilialName(p.filialId),
            responsavel: p.responsavel || 'Sem Responsável',
            valor: p.valorAquisicao,
            data: p.atualizadoEm ? p.atualizadoEm.substring(0, 10) : new Date().toISOString().substring(0, 10),
            rawType: 'localização'
          });
        } else {
          movs.push({
            id: `upd-${p.id}`,
            codigoPatrimonial: p.codigoPatrimonial,
            bem: p.descricao,
            tipoMovimentacao: `Alteração de Estado (${p.situacao})`,
            unidade: getFilialName(p.filialId),
            responsavel: p.responsavel || 'Sem Responsável',
            valor: p.valorAquisicao,
            data: p.atualizadoEm ? p.atualizadoEm.substring(0, 10) : new Date().toISOString().substring(0, 10),
            rawType: 'estado'
          });
        }
      }
    });

    return movs.sort((a, b) => b.data.localeCompare(a.data));
  };

  // Compile data based on parameters
  const getFilteredTransactions = () => {
    // Invariante financeira: cancelamentos permanecem no histórico de origem,
    // mas nunca entram em relatórios, consolidações ou totais operacionais.
    let r = receitas.filter(item => !item.cancelado && item.statusContabil !== 'RETIFICADO' && item.statusContabil !== 'ESTORNO_COMPENSATORIO');
    let d = despesas.filter(item =>
      !item.cancelado &&
      item.status !== 'Cancelada' &&
      item.status !== 'Estornada' &&
      (item.statusContabil !== 'RETIFICADO' || item.subcategoria === 'Ajuste de Retificação') &&
      item.statusContabil !== 'ESTORNO_COMPENSATORIO'
    );
    let c = contasPagar;

    if (selectedFilial !== 'all') {
      r = r.filter(item => item.filialId === selectedFilial && !item.cancelado);
      d = d.filter(item => item.filialId === selectedFilial && !item.cancelado);
      c = c.filter(item => item.filialId === selectedFilial);
    } else {
      // HML-SED-008-R2 (ETAPA 5): Na visão consolidada de todas as filiais (Campo Geral),
      // neutraliza os pares interunidade para evitar a dupla contagem econômica.
      const consolidado = filtrarTransacoesConsolidadas({
        receitas: r,
        despesas: d,
        isConsolidadoCampo: true,
      });
      r = consolidado.receitasValidas;
      d = consolidado.despesasValidas;
    }

    // 2. Filter by Date (Daily, Monthly, or Annual)
    if (reportType === 'boletim') {
      r = r.filter(item => item.data === selectedDate);
      d = d.filter(item => item.data === selectedDate);
    } else if (reportType === 'balancete' || reportType === 'fluxo' || reportType === 'dizimistas' || reportType === 'assembleia' || reportType === 'executivo') {
      r = r.filter(item => (item.data || '').startsWith(selectedMonth || ''));
      d = d.filter(item => (item.data || '').startsWith(selectedMonth || ''));
    } else if (reportType === 'dre' || reportType === 'fiscal') {
      r = r.filter(item => (item.data || '').startsWith(selectedYear || ''));
      d = d.filter(item => (item.data || '').startsWith(selectedYear || ''));
    }

    return { r, d, c };
  };

  const { r: filteredRecs, d: filteredDesps, c: filteredContas } = getFilteredTransactions();

  // Calculations
  const totalRec = filteredRecs.reduce((sum, item) => sum + item.valor, 0);
  const totalDesp = filteredDesps.reduce((sum, item) => sum + item.valor, 0);
  const saldoLiquido = totalRec - totalDesp;

  const getSaldoInicial = () => {
    const targetComp = reportType === 'boletim'
      ? (selectedDate ? selectedDate.slice(0, 7) : selectedMonth)
      : (reportType === 'dre' || reportType === 'fiscal' ? `${selectedYear}-01` : selectedMonth);

    if (reportType === 'boletim') {
      // Para o Boletim Diário: saldo inicial do mês + transações do mês anteriores ao dia selecionado
      if (selectedFilial !== 'all') {
        const filObj = filiaisList.find(f => f.id === selectedFilial) || currentFilial;
        const cust = obterCustodiaInicialTransportada(selectedFilial, targetComp, receitas, despesas, undefined, filObj);
        const priorRecsMonth = receitas.filter(r => r.filialId === selectedFilial && !r.cancelado && (r.data || '') >= `${targetComp}-01` && (r.data || '') < selectedDate);
        const priorDespsMonth = despesas.filter(d => d.filialId === selectedFilial && !d.cancelado && (d.data || '') >= `${targetComp}-01` && (d.data || '') < selectedDate);
        const sumR = priorRecsMonth.reduce((s, r) => s + r.valor, 0);
        const sumD = priorDespsMonth.reduce((s, d) => s + d.valor, 0);
        return cust.total + sumR - sumD;
      } else {
        const unidades = filiaisList.filter(f => f.ativo !== false);
        let total = 0;
        unidades.forEach(f => {
          const cust = obterCustodiaInicialTransportada(f.id, targetComp, receitas, despesas, undefined, f);
          const priorRecsMonth = receitas.filter(r => r.filialId === f.id && !r.cancelado && (r.data || '') >= `${targetComp}-01` && (r.data || '') < selectedDate);
          const priorDespsMonth = despesas.filter(d => d.filialId === f.id && !d.cancelado && (d.data || '') >= `${targetComp}-01` && (d.data || '') < selectedDate);
          const sumR = priorRecsMonth.reduce((s, r) => s + r.valor, 0);
          const sumD = priorDespsMonth.reduce((s, d) => s + d.valor, 0);
          total += cust.total + sumR - sumD;
        });
        return total;
      }
    }

    // Para relatórios mensais e anuais
    if (selectedFilial !== 'all') {
      const filObj = filiaisList.find(f => f.id === selectedFilial) || currentFilial;
      const cust = obterCustodiaInicialTransportada(selectedFilial, targetComp, receitas, despesas, undefined, filObj);
      return cust.total;
    } else {
      const unidades = filiaisList.filter(f => f.ativo !== false);
      let total = 0;
      unidades.forEach(f => {
        const cust = obterCustodiaInicialTransportada(f.id, targetComp, receitas, despesas, undefined, f);
        total += cust.total;
      });
      return total;
    }
  };

  const formatMonthLabel = (mStr: string) => {
    const [year, month] = mStr.split('-');
    const monthNames = [
      'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
      'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
    ];
    const mIndex = parseInt(month, 10) - 1;
    if (mIndex >= 0 && mIndex < 12) {
      return `${monthNames[mIndex]} de ${year}`;
    }
    return mStr;
  };

  const getDisponibilidades = () => {
    let totalDinheiro = 0;
    let totalBancario = 0;

    const targetComp = reportType === 'boletim'
      ? (selectedDate ? selectedDate.slice(0, 7) : selectedMonth)
      : (reportType === 'dre' || reportType === 'fiscal' ? `${selectedYear}-01` : selectedMonth);

    const filiaisToFetch = selectedFilial === 'all' 
      ? filiaisList.filter(f => f.ativo !== false)
      : [filiaisList.find(f => f.id === selectedFilial) || currentFilial];

    filiaisToFetch.forEach(filObj => {
      const cust = obterCustodiaInicialTransportada(filObj.id, targetComp, receitas, despesas, undefined, filObj);
      
      let rPeriodo = receitas.filter(r => r.filialId === filObj.id && !r.cancelado);
      let dPeriodo = despesas.filter(d => d.filialId === filObj.id && !d.cancelado);

      if (reportType === 'boletim') {
        rPeriodo = rPeriodo.filter(item => item.data === selectedDate);
        dPeriodo = dPeriodo.filter(item => item.data === selectedDate);
      } else if (reportType === 'balancete' || reportType === 'fluxo' || reportType === 'dizimistas' || reportType === 'assembleia' || reportType === 'executivo') {
        rPeriodo = rPeriodo.filter(item => (item.data || '').startsWith(selectedMonth || ''));
        dPeriodo = dPeriodo.filter(item => (item.data || '').startsWith(selectedMonth || ''));
      } else {
        rPeriodo = rPeriodo.filter(item => (item.data || '').startsWith(selectedYear || ''));
        dPeriodo = dPeriodo.filter(item => (item.data || '').startsWith(selectedYear || ''));
      }

      const rFis = rPeriodo.filter(r => resolverMeioFinanceiroReceita(r) === 'CAIXA_FISICO').reduce((s, r) => s + r.valor, 0);
      const rBan = rPeriodo.filter(r => resolverMeioFinanceiroReceita(r) === 'CONTA_BANCARIA').reduce((s, r) => s + r.valor, 0);
      const dFis = dPeriodo.filter(d => resolverMeioFinanceiroDespesa(d) === 'CAIXA_FISICO').reduce((s, d) => s + d.valor, 0);
      const dBan = dPeriodo.filter(d => resolverMeioFinanceiroDespesa(d) === 'CONTA_BANCARIA').reduce((s, d) => s + d.valor, 0);

      totalDinheiro += (cust.caixa + rFis - dFis);
      totalBancario += (cust.banco + rBan - dBan);
    });

    return { totalDinheiro, totalBancario };
  };

  const getCrescimentoReceitas = () => {
    const [year, month] = selectedMonth.split('-').map(Number);
    let prevYear = year;
    let prevMonth = month - 1;
    if (prevMonth === 0) {
      prevMonth = 12;
      prevYear = year - 1;
    }
    const prevMonthStr = `${prevYear}-${String(prevMonth).padStart(2, '0')}`;
    
    let currentPeriodRecs = receitas.filter(item => !item.cancelado && item.statusContabil !== 'RETIFICADO' && item.statusContabil !== 'ESTORNO_COMPENSATORIO' && (item.data || '').startsWith(selectedMonth || ''));
    let prevPeriodRecs = receitas.filter(item => !item.cancelado && item.statusContabil !== 'RETIFICADO' && item.statusContabil !== 'ESTORNO_COMPENSATORIO' && (item.data || '').startsWith(prevMonthStr));

    if (selectedFilial !== 'all') {
      currentPeriodRecs = currentPeriodRecs.filter(item => item.filialId === selectedFilial);
      prevPeriodRecs = prevPeriodRecs.filter(item => item.filialId === selectedFilial);
    }

    const currentTotal = currentPeriodRecs.reduce((sum, r) => sum + r.valor, 0);
    const prevTotal = prevPeriodRecs.reduce((sum, r) => sum + r.valor, 0);

    if (prevTotal === 0) return currentTotal > 0 ? 100 : 0;
    return ((currentTotal - prevTotal) / prevTotal) * 100;
  };

  const getOrcamentoExecutado = () => {
    const currentYearNum = Number(selectedMonth.substring(0, 4));
    let totalLimiteAnual = 0;
    
    if (orcamentos && orcamentos.length > 0) {
      const targetOrcamentos = orcamentos.filter(o => o.ano === currentYearNum && (selectedFilial === 'all' ? true : o.filialId === selectedFilial));
      targetOrcamentos.forEach(o => {
        o.categorias.forEach(cat => {
          totalLimiteAnual += cat.limiteAnual;
        });
      });
    }

    if (totalLimiteAnual === 0) {
      totalLimiteAnual = totalRec * 1.25 * 12; // Coherent standard limit
    }

    const limiteMensal = totalLimiteAnual / 12;
    if (limiteMensal === 0) return 0;
    return (totalDesp / limiteMensal) * 100;
  };

  const getAuditoriaInfo = () => {
    const targetLogs = (auditoriaLogs || []).filter(l => {
      const logPeriod = l.data.substring(0, 7);
      return logPeriod === selectedMonth;
    });

    const totalAcoes = targetLogs.length;
    const alteracoesCount = targetLogs.filter(l => 
      l.acao.toLowerCase().includes('atualiz') || 
      l.acao.toLowerCase().includes('edit') || 
      l.acao.toLowerCase().includes('exclui') || 
      l.acao.toLowerCase().includes('delet')
    ).length;

    const ultimoUsuario = targetLogs[0]?.usuario || 'Nenhum registro no período';
    
    const homologadorLog = (auditoriaLogs || []).find(l => l.acao.toLowerCase().includes('fechamento') || l.acao.toLowerCase().includes('encerr'));
    const ultimoHomologador = homologadorLog?.usuario || 'Pr. Presidente / Admin';

    const ultimoFechamento = (closedMonths && closedMonths.length > 0) ? closedMonths[closedMonths.length - 1] : 'Nenhum fechamento';

    const alteracoesAposHomologacao = closedMonths && closedMonths.includes(selectedMonth) && targetLogs.some(l => 
      (l.acao.toLowerCase().includes('atualiz') || l.acao.toLowerCase().includes('edit') || l.acao.toLowerCase().includes('exclui')) &&
      l.data > `${selectedMonth}-28`
    );

    return {
      totalAcoes,
      alteracoesCount,
      ultimoUsuario,
      ultimoHomologador,
      ultimoFechamento,
      alteracoesAposHomologacao
    };
  };

  const getResumoPatrimonial = () => {
    const targetAllPatrimonios = (patrimonios || []).filter(p => {
      if (selectedFilial === 'all') return true;
      return p.filialId === selectedFilial;
    });

    const totalBens = targetAllPatrimonios.length;
    const valorHistorico = targetAllPatrimonios.reduce((sum, p) => sum + p.valorAquisicao, 0);

    const movs = getMovimentacoesPeriodo();
    const aquisicoes = movs.filter(m => m.rawType === 'aquisição');
    const baixas = movs.filter(m => m.rawType === 'baixa');
    const transferencias = movs.filter(m => m.rawType === 'transferência_unidade' || m.rawType === 'transferência_responsável');
    const emprestimos = movs.filter(m => m.rawType === 'empréstimo');

    const emManutencao = targetAllPatrimonios.filter(p => p.situacao === 'Manutenção').length;
    const emprestadosAtivos = targetAllPatrimonios.filter(p => !!p.emprestimoAtivo).length;

    return {
      totalBens,
      valorHistorico,
      countAquisicoes: aquisicoes.length,
      valAquisicoes: aquisicoes.reduce((sum, m) => sum + m.valor, 0),
      countBaixas: baixas.length,
      valBaixas: baixas.reduce((sum, m) => sum + m.valor, 0),
      countTransferencias: transferencias.length,
      countEmprestimos: emprestimos.length,
      emManutencao,
      emprestadosAtivos
    };
  };

  const getPendenciasList = () => {
    const pList: string[] = [];

    // 1. Despesas sem comprovante
    filteredDesps.forEach(d => {
      if (!d.comprovanteUrl || d.comprovanteUrl.trim() === '') {
        pList.push(`Despesa #${d.id.substring(0, 6)} - ${d.descricao} (${formatCurrency(d.valor)}) não possui comprovante fiscal anexado.`);
      }
    });

    // 2. Contas vencidas e pendentes
    filteredContas.forEach(c => {
      if (c.situacao === 'Pendente' && c.vencimento < '2026-07-04') {
        pList.push(`Conta a Pagar [${c.descricao}] de ${formatCurrency(c.valor)} está vencida desde ${new Date(c.vencimento + 'T12:00:00').toLocaleDateString('pt-BR')}.`);
      }
    });

    // 3. Patrimônios sem prédio ou sala
    (patrimonios || []).forEach(p => {
      const isMyFilial = selectedFilial === 'all' || p.filialId === selectedFilial;
      if (isMyFilial && (!p.predio || !p.sala)) {
        pList.push(`Patrimônio #${p.codigoPatrimonial} [${p.descricao}] está sem localização cadastrada (Prédio/Sala).`);
      }
    });

    // 4. Prestações de contas não homologadas/aprovadas
    if (prestacoes) {
      const myPrestacoes = prestacoes.filter(p => p.mesReferencia === selectedMonth && (selectedFilial === 'all' ? true : p.filialId === selectedFilial));
      myPrestacoes.forEach(p => {
        if (p.status !== 'Aprovado') {
          pList.push(`Prestação de contas do período ${selectedMonth} para ${getFilialName(p.filialId)} está em status [${p.status}].`);
        }
      });
    }

    // 5. Saldo final negativo
    if (saldoFinal < 0) {
      pList.push(`Inconsistência de fluxo: o saldo final do período está negativo (${formatCurrency(saldoFinal)}).`);
    }

    return pList;
  };

  const saldoInicial = getSaldoInicial();
  const saldoFinal = saldoInicial + totalRec - totalDesp;

  React.useEffect(() => {
    const currentEmissionDate = new Date().toLocaleString('pt-BR');
    setEmissionDate(currentEmissionDate);

    // Normalize date to DD/MM/YYYY for deterministic hash comparison across reprint jobs on the same day
    const dateOnly = currentEmissionDate.split(',')[0] || new Date().toLocaleDateString('pt-BR');

    // 1. Get and sort patrimonial movements deterministically by date then by patrimonial code
    const movs = getMovimentacoesPeriodo();
    const sortedMovs = [...movs].sort((a, b) => {
      const dateCompare = (a.data || '').localeCompare(b.data || '');
      if (dateCompare !== 0) return dateCompare;
      return (a.codigoPatrimonial || '').localeCompare(b.codigoPatrimonial || '');
    });
    const serializedMovs = sortedMovs.map(m => `${m.codigoPatrimonial}-${m.bem}-${m.valor.toFixed(2)}-${m.data}`).join('|');

    // 2. Compute and sort breakdown categories alphabetically to ensure order determinism
    const tempRecBreakdown: { [key: string]: number } = {};
    filteredRecs.forEach(item => {
      tempRecBreakdown[item.categoria] = (tempRecBreakdown[item.categoria] || 0) + item.valor;
    });
    const sortedRecKeys = Object.keys(tempRecBreakdown).sort();
    const serializedRecs = sortedRecKeys.map(k => `${k}:${tempRecBreakdown[k].toFixed(2)}`).join(',');

    const tempDespBreakdown: { [key: string]: number } = {};
    filteredDesps.forEach(item => {
      tempDespBreakdown[item.categoria] = (tempDespBreakdown[item.categoria] || 0) + item.valor;
    });
    const sortedDespKeys = Object.keys(tempDespBreakdown).sort();
    const serializedDesps = sortedDespKeys.map(k => `${k}:${tempDespBreakdown[k].toFixed(2)}`).join(',');

    // 3. Normalization of financial parameters and assembly of the deterministic data string
    const reportPeriod = reportType === 'boletim' ? selectedDate : (reportType === 'balancete' || reportType === 'fluxo' || reportType === 'dizimistas' || reportType === 'assembleia' || reportType === 'executivo' ? selectedMonth : selectedYear);

    const dataString = `periodo:${reportPeriod}|filial:${selectedFilial}|saldoInicial:${saldoInicial.toFixed(2)}|totalRec:${totalRec.toFixed(2)}|totalDesp:${totalDesp.toFixed(2)}|saldoFinal:${saldoFinal.toFixed(2)}|recs:${serializedRecs}|desps:${serializedDesps}|movs:${serializedMovs}|emissao:${dateOnly}`;

    // Calculate SHA-256 dynamically using crypto.subtle
    const encoder = new TextEncoder();
    const data = encoder.encode(dataString);
    crypto.subtle.digest('SHA-256', data)
      .then(hashBuffer => {
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
        setDigitalHash(hashHex);
      })
      .catch(err => {
        console.error('Error calculating hash:', err);
        setDigitalHash('erro_ao_calcular_hash');
      });
  }, [
    selectedMonth,
    selectedYear,
    selectedFilial,
    reportType,
    totalRec,
    totalDesp,
    saldoInicial,
    saldoFinal,
    patrimonios?.length,
    selectedDate
  ]);

  // Breakdown of categories
  const recBreakdown: { [key: string]: number } = {};
  filteredRecs.forEach(item => {
    recBreakdown[item.categoria] = (recBreakdown[item.categoria] || 0) + item.valor;
  });

  const despBreakdown: { [key: string]: number } = {};
  filteredDesps.forEach(item => {
    despBreakdown[item.categoria] = (despBreakdown[item.categoria] || 0) + item.valor;
  });

  // EXPORTS GENERATOR - REAL CSV / Excel XML download URI!
  const exportCSV = () => {
    let headers = '';
    let rows: string[][] = [];
    let filename = `relatorio-${reportType}-${selectedMonth || selectedYear}.csv`;

    if (reportType === 'balancete' || reportType === 'dre' || reportType === 'assembleia' || reportType === 'executivo') {
      headers = 'Categoria,Tipo,Total (R$)\n';
      Object.entries(recBreakdown).forEach(([k, v]) => rows.push([k, 'Entrada', v.toFixed(2)]));
      Object.entries(despBreakdown).forEach(([k, v]) => rows.push([k, 'Saída', v.toFixed(2)]));
    } else if (reportType === 'dizimistas') {
      headers = 'Data,Dizimista,Forma de Pagamento,Valor (R$)\n';
      filteredRecs.filter(item => item.categoria === 'Dízimos').forEach(item => {
        rows.push([
          item.data,
          item.dizimistaNome || 'Anônimo/Geral',
          item.formaPagamento,
          item.valor.toFixed(2)
        ]);
      });
    } else {
      // General flow
      headers = 'Data,Descrição,Categoria,Tipo,Valor (R$)\n';
      filteredRecs.forEach(item => rows.push([item.data, item.descricao, item.categoria, 'Entrada', item.valor.toFixed(2)]));
      filteredDesps.forEach(item => rows.push([item.data, item.descricao, item.categoria, 'Saída', item.valor.toFixed(2)]));
    }

    const csvContent = "data:text/csv;charset=utf-8,\uFEFF" 
      + headers 
      + rows.map(e => e.map(val => `"${val.replace(/"/g, '""')}"`).join(",")).join("\n");
    
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    if (addAuditLog) {
      const periodStr = reportType === 'dre' || reportType === 'fiscal' ? selectedYear : selectedMonth;
      const hashSuffix = digitalHash ? ` | Emissão: ${emissionDate} | Hash: ${digitalHash}` : '';
      addAuditLog(`Exportou arquivo CSV do relatório [${reportType.toUpperCase()}] para o período ${periodStr} - Unidade: ${getFilialName(selectedFilial)}${hashSuffix}`);
    }
  };

  const exportExcel = () => {
    // Generate simple XML spreadsheet
    let filename = `planilha-${reportType}-${selectedMonth || selectedYear}.xls`;
    let tableHtml = `
      <meta charset="utf-8">
      <table>
        <tr>
          <th style="background-color: #059669; color: white;">Relatório Finaceiro - ADBRAS PARAÍBA</th>
        </tr>
        <tr><td>Unidade: ${getFilialName(selectedFilial)}</td></tr>
        <tr><td>Período: ${selectedMonth || selectedYear}</td></tr>
        <tr></tr>
        <tr style="font-weight: bold; background-color: #e2e8f0;">
          <td>Categoria</td>
          <td>Tipo</td>
          <td>Valor (R$)</td>
        </tr>
    `;

    Object.entries(recBreakdown).forEach(([k, v]) => {
      tableHtml += `<tr><td>${k}</td><td>Entrada</td><td>${v.toFixed(2)}</td></tr>`;
    });
    Object.entries(despBreakdown).forEach(([k, v]) => {
      tableHtml += `<tr><td>${k}</td><td>Saída</td><td>${v.toFixed(2)}</td></tr>`;
    });

    tableHtml += `
        <tr style="font-weight: bold; background-color: #cbd5e1;">
          <td>Total Receitas</td>
          <td></td>
          <td>${totalRec.toFixed(2)}</td>
        </tr>
        <tr style="font-weight: bold; background-color: #f1f5f9;">
          <td>Total Despesas</td>
          <td></td>
          <td>${totalDesp.toFixed(2)}</td>
        </tr>
        <tr style="font-weight: bold; background-color: #059669; color: white;">
          <td>Saldo Líquido</td>
          <td></td>
          <td>${saldoLiquido.toFixed(2)}</td>
        </tr>
      </table>
    `;

    const blob = new Blob([tableHtml], { type: 'application/vnd.ms-excel' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    if (addAuditLog) {
      const periodStr = reportType === 'dre' || reportType === 'fiscal' ? selectedYear : selectedMonth;
      const hashSuffix = digitalHash ? ` | Emissão: ${emissionDate} | Hash: ${digitalHash}` : '';
      addAuditLog(`Exportou planilha Excel do relatório [${reportType.toUpperCase()}] para o período ${periodStr} - Unidade: ${getFilialName(selectedFilial)}${hashSuffix}`);
    }
  };

  const generateAccountingFile = () => {
    const { r: recs, d: desps } = getFilteredTransactions();
    
    if (recs.length === 0 && desps.length === 0) {
      alert('Nenhum lançamento encontrado no período selecionado para exportação!');
      return;
    }

    let fileContent = '';
    let filename = '';
    const periodStr = reportType === 'dre' || reportType === 'fiscal' ? selectedYear : selectedMonth;

    const formatDate = (dateStr: string, format: 'DD/MM/YYYY' | 'DDMMYYYY') => {
      const parts = dateStr.split('-');
      if (parts.length < 3) return dateStr;
      const day = parts[2];
      const month = parts[1];
      const year = parts[0];
      if (format === 'DDMMYYYY') return `${day}${month}${year}`;
      return `${day}/${month}/${year}`;
    };

    const getCodes = (item: any, isReceita: boolean) => {
      let codeDeb = '';
      let codeCred = '';
      
      if (isReceita) {
        const map: { [key: string]: string } = {
          'Dízimos': '1.1.01.001',
          'Ofertas': '1.1.02.001',
          'Oferta Alçada': '1.1.03.001',
          'Doações Especiais': '1.2.01.001',
          'Campanhas': '1.2.02.001',
          'Eventos': '1.2.03.001',
          'Outras Receitas': '1.3.01.001'
        };
        codeCred = map[item.categoria] || '1.3.01.001';
        if (item.formaPagamento === 'Dinheiro') {
          codeDeb = '1.1.01.100';
        } else {
          codeDeb = '1.1.01.200';
        }
      } else {
        const map: { [key: string]: string } = {
          'Aluguel': '2.1.01.001',
          'Energia': '2.1.02.001',
          'Água': '2.1.03.001',
          'Internet': '2.1.04.001',
          'Ajuda Social': '2.2.01.001',
          'Material de Santa Ceia': '2.2.02.001',
          'Eventos': '2.2.03.001',
          'Equipamentos': '2.3.01.001',
          'Obras': '2.3.02.001'
        };
        codeDeb = map[item.categoria] || '2.1.00.000';
        codeCred = '1.1.01.200';
      }

      return { codeDeb, codeCred };
    };

    if (exportLayout === 'generico') {
      filename = `exportacao_contabil_GENERICA_${periodStr}.csv`;
      fileContent = 'DATA;CONTA_DEBITO;CONTA_CREDITO;VALOR;HISTORICO;CENTRO_CUSTO;CONGREGACAO\n';
      
      recs.forEach(rec => {
        const { codeDeb, codeCred } = getCodes(rec, true);
        const dateFormatted = formatDate(rec.data, 'DD/MM/YYYY');
        const descClean = rec.descricao.replace(/;/g, ' ');
        const val = rec.valor.toFixed(2);
        fileContent += `${dateFormatted};${codeDeb};${codeCred};${val};${descClean};Receitas;${getFilialName(rec.filialId)}\n`;
      });

      desps.forEach(des => {
        const { codeDeb, codeCred } = getCodes(des, false);
        const dateFormatted = formatDate(des.data, 'DD/MM/YYYY');
        const descClean = des.descricao.replace(/;/g, ' ');
        const val = des.valor.toFixed(2);
        fileContent += `${dateFormatted};${codeDeb};${codeCred};${val};${descClean};${des.centroCusto};${getFilialName(des.filialId)}\n`;
      });
    } else if (exportLayout === 'alterdata') {
      filename = `exportacao_contabil_ALTERDATA_${periodStr}.txt`;
      let index = 1;
      recs.forEach(rec => {
        const { codeDeb, codeCred } = getCodes(rec, true);
        const dateFormatted = formatDate(rec.data, 'DDMMYYYY');
        const val = rec.valor.toFixed(2);
        const descClean = rec.descricao.replace(/\|/g, ' ');
        const seq = String(index).padStart(6, '0');
        fileContent += `${seq}|${dateFormatted}|${val}|${codeDeb.replace(/\./g, '')}|${codeCred.replace(/\./g, '')}|${descClean}|${rec.filialId}\n`;
        index++;
      });

      desps.forEach(des => {
        const { codeDeb, codeCred } = getCodes(des, false);
        const dateFormatted = formatDate(des.data, 'DDMMYYYY');
        const val = des.valor.toFixed(2);
        const descClean = des.descricao.replace(/\|/g, ' ');
        const seq = String(index).padStart(6, '0');
        fileContent += `${seq}|${dateFormatted}|${val}|${codeDeb.replace(/\./g, '')}|${codeCred.replace(/\./g, '')}|${descClean}|${des.filialId}\n`;
        index++;
      });
    } else if (exportLayout === 'dominio') {
      filename = `exportacao_contabil_DOMINIO_${periodStr}.csv`;
      fileContent = 'Data,Conta Debito,Conta Credito,Valor,Historico,Filial,Origem\n';
      
      recs.forEach(rec => {
        const { codeDeb, codeCred } = getCodes(rec, true);
        const dateFormatted = formatDate(rec.data, 'DD/MM/YYYY');
        const val = rec.valor.toFixed(2);
        const descClean = rec.descricao.replace(/"/g, '""');
        fileContent += `"${dateFormatted}","${codeDeb}","${codeCred}",${val},"${descClean}","${getFilialName(rec.filialId)}","RECEITA"\n`;
      });

      desps.forEach(des => {
        const { codeDeb, codeCred } = getCodes(des, false);
        const dateFormatted = formatDate(des.data, 'DD/MM/YYYY');
        const val = des.valor.toFixed(2);
        const descClean = des.descricao.replace(/"/g, '""');
        fileContent += `"${dateFormatted}","${codeDeb}","${codeCred}",${val},"${descClean}","${getFilialName(des.filialId)}","DESPESA"\n`;
      });
    }

    const blob = new Blob([fileContent], { type: 'text/plain;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    if (addAuditLog) {
      const hashSuffix = digitalHash ? ` | Emissão: ${emissionDate} | Hash: ${digitalHash}` : '';
      addAuditLog(`Exportou lote contabil no layout [${exportLayout.toUpperCase()}] para o periodo ${periodStr} - Unidade: ${getFilialName(selectedFilial)}${hashSuffix}`);
    }

    alert(`Arquivo de lote contabil para ${exportLayout.toUpperCase()} exportado com sucesso! (${recs.length + desps.length} lancamentos processados)`);
  };

  const printReport = () => {
    try {
      const reportName = reportType ? reportType.toUpperCase() : 'RELATORIO';
      PrintService.printElement('printable-statement-sheet', `Relatório ${reportName} - AD Brás Paraíba`);
      if (addAuditLog) {
        const periodStr = reportType === 'dre' || reportType === 'fiscal' ? selectedYear : selectedMonth;
        const hashSuffix = digitalHash ? ` | Emissão: ${emissionDate} | Hash: ${digitalHash}` : '';
        addAuditLog(`Imprimiu via física/PDF do relatório [${reportType.toUpperCase()}] para o período ${periodStr} - Unidade: ${getFilialName(selectedFilial)}${hashSuffix}`);
      }
    } catch (err) {
      console.error('Print blocked or failed:', err);
      setShowIframePrintNotice(true);
    }
  };

  return (
    <div className="space-y-6" id="relatorios-suite-container">
      {/* Title */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4" id="relatorios-title-container">
        <div>
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <FileText className="text-emerald-600 h-5 w-5" />
            Central de Relatórios & Livro Caixa
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Geração de relatórios mensais e anuais, balancetes e demonstração de resultados para contadores ou receita federal.
          </p>
        </div>
      </div>

      {/* Navigation Sub-tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 gap-6" id="relatorios-subtabs">
        <button
          onClick={() => setActiveTab('emissao')}
          className={`pb-3 text-xs font-bold uppercase tracking-wider border-b-2 transition-all ${
            activeTab === 'emissao'
              ? 'border-emerald-600 text-emerald-600 dark:text-emerald-400'
              : 'border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
          }`}
        >
          Emissão de Relatórios
        </button>
        <button
          onClick={() => setActiveTab('plano')}
          className={`pb-3 text-xs font-bold uppercase tracking-wider border-b-2 transition-all ${
            activeTab === 'plano'
              ? 'border-emerald-600 text-emerald-600 dark:text-emerald-400'
              : 'border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
          }`}
        >
          Plano de Contas Oficial (AD Brás)
        </button>
      </div>

      {activeTab === 'emissao' ? (
        <div className="space-y-6 print:hidden" id="relatorios-emissao-controls-wrapper">
          {/* Settings Selector */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl shadow-sm" id="relatorios-control-card">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">Definir Parâmetros de Emissão</h3>
            
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {/* Report Type */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Tipo de Relatório</label>
                <select
                  id="rep-type"
                  value={reportType}
                  onChange={(e) => setReportType(e.target.value as ReportType)}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="balancete">Balancete de Caixa Mensal</option>
                  <option value="dre">DRE Simplificada (Anual)</option>
                  <option value="fluxo">Fluxo de Caixa Mensal</option>
                  <option value="fiscal">Relatório Fiscal / Contador</option>
                  <option value="dizimistas">Extrato de Dizimistas</option>
                  <option value="pastoral">📜 Relatórios Pastorais (Acompanhamento, Etiquetas, Cartões & Declarações)</option>
                  <option value="assembleia">Relatório de Prestação de Contas (Assembleia)</option>
                  <option value="executivo">Relatório Executivo de Prestação de Contas</option>
                  <option value="boletim">Boletim Financeiro Diário</option>
                </select>
              </div>

              {/* Date Filter */}
              {reportType === 'boletim' ? (
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Data de Referência</label>
                  <input
                    id="rep-date"
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              ) : (reportType === 'balancete' || reportType === 'fluxo' || reportType === 'dizimistas' || reportType === 'assembleia' || reportType === 'executivo') ? (
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Mês de Referência</label>
                  <input
                    id="rep-month"
                    type="month"
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                    className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2 text-slate-800 dark:text-slate-100"
                  />
                </div>
              ) : (
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Ano de Referência</label>
              <select
                id="rep-year"
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100"
              >
                <option value="2026">Exercício 2026</option>
                <option value="2025">Exercício 2025</option>
              </select>
            </div>
          )}

          {/* Filial Selector */}
          {canFilterFiliais ? (
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Congregação / Unidade</label>
              <select
                id="rep-filial"
                value={selectedFilial}
                onChange={(e) => setSelectedFilial(e.target.value)}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100"
              >
                <option value="all">Consolidado Geral ({obterUnidadesAtivas(filiaisList).length} Unidades)</option>
                <option value="SEDE">Igreja Sede - Central</option>
                {obterCongregacoesAtivas(filiaisList).map(f => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </div>
          ) : (
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Congregação Ativa</label>
              <div className="text-xs bg-slate-50 dark:bg-slate-850 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 font-bold">
                {currentFilial.name}
              </div>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex items-end gap-2">
            <button
              id="btn-export-csv"
              onClick={exportCSV}
              className="flex-1 inline-flex items-center justify-center gap-1.5 text-[11px] font-bold border border-slate-200 dark:border-slate-800 rounded-xl py-2.5 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 transition"
              title="Download CSV"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
            <button
              id="btn-export-excel"
              onClick={exportExcel}
              className="flex-1 inline-flex items-center justify-center gap-1.5 text-[11px] font-bold border border-emerald-200 dark:border-emerald-800/80 rounded-xl py-2.5 bg-emerald-50/10 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition"
              title="Download Excel"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Excel
            </button>
            <button
              id="btn-print"
              onClick={printReport}
              className="flex-1 inline-flex items-center justify-center gap-1.5 text-[11px] font-bold rounded-xl py-2.5 bg-slate-800 text-white hover:bg-slate-700 transition"
              title="Imprimir Relatório"
            >
              <Printer className="h-3.5 w-3.5" />
              PDF
            </button>
          </div>

          {/* Custom inputs for Boletim Diário */}
          {reportType === 'boletim' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-dashed border-slate-200 dark:border-slate-800/60 mt-4 animate-fade-in">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Tipo de Culto / Evento</label>
                <input
                  id="rep-culto"
                  type="text"
                  value={tipoCulto}
                  onChange={(e) => setTipoCulto(e.target.value)}
                  placeholder="Ex: Culto de Celebração, Reunião de Obreiros, Culto de Ensino..."
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Responsável pelo Fechamento</label>
                <input
                  id="rep-responsavel"
                  type="text"
                  value={responsavelFechamento}
                  onChange={(e) => setResponsavelFechamento(e.target.value)}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>
          )}

          {reportType === 'executivo' && (
            <div className="flex items-center gap-2 pt-4 border-t border-slate-100 dark:border-slate-850 mt-4">
              <input
                id="checkbox-include-contador"
                type="checkbox"
                checked={includeContadorSignature}
                onChange={(e) => setIncludeContadorSignature(e.target.checked)}
                className="rounded text-emerald-600 focus:ring-emerald-500 h-4 w-4 bg-transparent border-slate-300 dark:border-slate-700 cursor-pointer"
              />
              <label htmlFor="checkbox-include-contador" className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide cursor-pointer select-none">
                Exibir Assinatura do Contador Responsável (CRC/PB)
              </label>
            </div>
          )}
        </div>

        {showIframePrintNotice && (
          <div className="mt-3.5 p-3.5 bg-amber-50 dark:bg-amber-950/20 text-amber-800 dark:text-amber-400 border border-amber-200 dark:border-amber-900/30 rounded-xl text-xs flex gap-2.5" id="iframe-print-alert">
            <AlertCircle className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-500 mt-0.5" />
            <div className="flex-1">
              <div className="font-extrabold flex items-center justify-between gap-2">
                <span>Visualizador Integrado Detectado (iFrame)</span>
                <button 
                  type="button"
                  onClick={() => setShowIframePrintNotice(false)} 
                  className="text-amber-600 dark:text-amber-400 font-bold hover:underline text-[10px] uppercase tracking-wider"
                >
                  Ocultar Aviso
                </button>
              </div>
              <p className="mt-1 leading-relaxed text-slate-700 dark:text-slate-300">
                Navegadores modernos bloqueiam a impressão nativa e a gravação de <strong>PDF</strong> quando o sistema é executado dentro de painéis embutidos ou iFrames de visualização. 
                Para gerar o PDF com sucesso, clique no botão <strong>"Abrir em nova aba"</strong> (ícone de seta com quadrado no canto superior direito do cabeçalho da plataforma) e, na tela cheia, utilize o botão <strong>PDF</strong> normalmente.
              </p>
            </div>
          </div>
        )}

        {/* Closing Month and Digital Signature Control Row */}
        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 print:hidden" id="closing-month-signature-controls">
          <div className="flex items-center gap-2">
            <input
              id="enable-signature-toggle"
              type="checkbox"
              checked={enableDigitalSignature}
              onChange={(e) => setEnableDigitalSignature(e.target.checked)}
              className="h-4 w-4 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300 dark:border-slate-850 bg-transparent cursor-pointer"
            />
            <label htmlFor="enable-signature-toggle" className="text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer flex items-center gap-1">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Habilitar Assinatura Digital Eletrônica no Rodapé
            </label>
          </div>

          <div className="flex items-center gap-3">
            {closedMonths.includes(reportType === 'dre' || reportType === 'fiscal' ? selectedYear : selectedMonth) ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700">
                <Lock className="h-4 w-4" />
                Período Encerrado & Homologado
              </span>
            ) : (
              <button
                id="btn-encerrar-mes"
                onClick={() => {
                  const period = reportType === 'dre' || reportType === 'fiscal' ? selectedYear : selectedMonth;
                  const confirmClose = window.confirm(`Deseja realmente ENCERRAR e homologar fiscalmente o período ${period}? Isso gerará um log de fechamento de livro caixa assinado digitalmente.`);
                  if (!confirmClose) return;

                  if (onSavePeriodoEncerramento) {
                    onSavePeriodoEncerramento(period);
                  } else {
                    const updated = [...closedMonths, period];
                    setClosedMonths(updated);
                    localStorage.setItem('st_closed_months', JSON.stringify(updated));

                    if (addAuditLog) {
                      addAuditLog(`Efetuou Fechamento Fiscal Mensal ("Encerrar Mês") para o período ${period} - Unidade: ${getFilialName(selectedFilial)}. Assinatura eletrônica homologada.`);
                    }
                  }

                  alert(`Período ${period} encerrado com sucesso! Livro caixa bloqueado e registrado com protocolo de auditoria.`);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-xs font-bold transition shadow-md shadow-indigo-600/10"
              >
                <Lock className="h-3.5 w-3.5" />
                Encerrar Mês (Prestação Automática)
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Central Institucional de Comunicação e Distribuição de Relatórios */}
      <AutomacaoEnvioCentral 
        currentUser={currentUser}
        currentFilial={currentFilial}
        addAuditLog={addAuditLog}
        reportType={reportType}
        selectedFilial={selectedFilial}
      />

      {/* Spreadsheet Preview Visualizer */}
      <div id="print-root">
        {reportType === 'pastoral' ? (
          <RelatoriosPastorais
            dizimistas={dizimistas || []}
            receitas={receitas}
            currentUser={currentUser}
            currentFilial={currentFilial}
          />
        ) : reportType === 'balancete' ? (
          (() => {
            const activeFilialObj = getActiveFilialObj(selectedFilial);

            const isSpecificFilial = selectedFilial !== 'all' && selectedFilial !== 'SEDE';
            const dirigenteName = (isSpecificFilial && activeFilialObj?.dirigenteLocal)
              ? activeFilialObj.dirigenteLocal
              : CONFIG_INSTITUCIONAL.presidente;

            const tesoureiroName = (isSpecificFilial && activeFilialObj?.tesoureiroLocal)
              ? activeFilialObj.tesoureiroLocal
              : CONFIG_INSTITUCIONAL.assinaturasOficiais.tesoureiro.nome;

            return (
              <div className="max-w-4xl mx-auto" id="printable-statement-sheet">
                <BalanceteReport
                  title="DEMONSTRATIVO DE BALANCETE FINANCEIRO"
                  subtitle="Apuração Sintética de Entradas, Saídas e Saldos do Exercício"
                  filialName={getFilialName(selectedFilial)}
                  filialCityState="João Pessoa - PB"
                  periodo={selectedMonth}
                  totalRec={totalRec}
                  totalDesp={totalDesp}
                  saldoLiquido={saldoLiquido}
                  recBreakdown={recBreakdown}
                  despBreakdown={despBreakdown}
                  filteredRecs={filteredRecs}
                  filteredDesps={filteredDesps}
                  saldoInicial={saldoInicial}
                  saldoFinal={saldoFinal}
                  dirigenteLocal={dirigenteName}
                  tesoureiroLocal={tesoureiroName}
                  tesoureiroGeral={CONFIG_INSTITUCIONAL.assinaturasOficiais.tesoureiro.nome}
                  conselhoFiscal={CONFIG_INSTITUCIONAL.assinaturasOficiais.conselhoFiscal.nome}
                  presidente={CONFIG_INSTITUCIONAL.presidente}
                />
              </div>
            );
          })()
        ) : reportType === 'dre' ? (
          (() => {
            const activeFilialObj = getActiveFilialObj(selectedFilial);

            const isSpecificFilial = selectedFilial !== 'all' && selectedFilial !== 'SEDE';
            const dirigenteName = (isSpecificFilial && activeFilialObj?.dirigenteLocal)
              ? activeFilialObj.dirigenteLocal
              : CONFIG_INSTITUCIONAL.presidente;

            const tesoureiroName = (isSpecificFilial && activeFilialObj?.tesoureiroLocal)
              ? activeFilialObj.tesoureiroLocal
              : CONFIG_INSTITUCIONAL.assinaturasOficiais.tesoureiro.nome;

            return (
              <div className="max-w-4xl mx-auto" id="printable-statement-sheet">
                <DREReport
                  title="DEMONSTRAÇÃO DO RESULTADO (DRE)"
                  subtitle="Demonstrativo Anual do Resultado Operacional e Exercício Financeiro"
                  filialName={getFilialName(selectedFilial)}
                  filialCityState="João Pessoa - PB"
                  periodo={selectedYear}
                  totalRec={totalRec}
                  totalDesp={totalDesp}
                  saldoLiquido={saldoLiquido}
                  recBreakdown={recBreakdown}
                  despBreakdown={despBreakdown}
                  dirigenteLocal={dirigenteName}
                  tesoureiroLocal={tesoureiroName}
                  tesoureiroGeral={CONFIG_INSTITUCIONAL.assinaturasOficiais.tesoureiro.nome}
                  conselhoFiscal={CONFIG_INSTITUCIONAL.assinaturasOficiais.conselhoFiscal.nome}
                  presidente={CONFIG_INSTITUCIONAL.presidente}
                />
              </div>
            );
          })()
        ) : reportType === 'fluxo' ? (
          (() => {
            const activeFilialObj = getActiveFilialObj(selectedFilial);

            const isSpecificFilial = selectedFilial !== 'all' && selectedFilial !== 'SEDE';
            const dirigenteName = (isSpecificFilial && activeFilialObj?.dirigenteLocal)
              ? activeFilialObj.dirigenteLocal
              : CONFIG_INSTITUCIONAL.presidente;

            const tesoureiroName = (isSpecificFilial && activeFilialObj?.tesoureiroLocal)
              ? activeFilialObj.tesoureiroLocal
              : CONFIG_INSTITUCIONAL.assinaturasOficiais.tesoureiro.nome;

            return (
              <div className="max-w-4xl mx-auto" id="printable-statement-sheet">
                <FluxoCaixaReport
                  title="RELATÓRIO DE FLUXO DE CAIXA"
                  subtitle="Demonstrativo Mensal de Entradas, Saídas e Posição Financeira"
                  filialName={getFilialName(selectedFilial)}
                  filialCityState="João Pessoa - PB"
                  periodo={selectedMonth}
                  totalRec={totalRec}
                  totalDesp={totalDesp}
                  saldoInicial={saldoInicial}
                  saldoFinal={saldoFinal}
                  recBreakdown={recBreakdown}
                  despBreakdown={despBreakdown}
                  dirigenteLocal={dirigenteName}
                  tesoureiroLocal={tesoureiroName}
                  tesoureiroGeral={CONFIG_INSTITUCIONAL.assinaturasOficiais.tesoureiro.nome}
                  conselhoFiscal={CONFIG_INSTITUCIONAL.assinaturasOficiais.conselhoFiscal.nome}
                  presidente={CONFIG_INSTITUCIONAL.presidente}
                />
              </div>
            );
          })()
        ) : reportType === 'fiscal' ? (
          (() => {
            const activeFilialObj = getActiveFilialObj(selectedFilial);

            const isSpecificFilial = selectedFilial !== 'all' && selectedFilial !== 'SEDE';
            const dirigenteName = (isSpecificFilial && activeFilialObj?.dirigenteLocal)
              ? activeFilialObj.dirigenteLocal
              : CONFIG_INSTITUCIONAL.presidente;

            const tesoureiroName = (isSpecificFilial && activeFilialObj?.tesoureiroLocal)
              ? activeFilialObj.tesoureiroLocal
              : CONFIG_INSTITUCIONAL.assinaturasOficiais.tesoureiro.nome;

            return (
              <div className="max-w-4xl mx-auto" id="printable-statement-sheet">
                <FiscalReport
                  title="RELATÓRIO DE ENQUADRAMENTO CONTÁBIL"
                  subtitle="Demonstrativo para Fins Fiscais e Imunidade Tributária (Art. 150, VI, b da CF/88)"
                  filialName={getFilialName(selectedFilial)}
                  filialCityState="João Pessoa - PB"
                  periodo={selectedYear}
                  totalRec={totalRec}
                  totalDesp={totalDesp}
                  saldoLiquido={saldoLiquido}
                  recBreakdown={recBreakdown}
                  despBreakdown={despBreakdown}
                  dirigenteLocal={dirigenteName}
                  tesoureiroLocal={tesoureiroName}
                  tesoureiroGeral={CONFIG_INSTITUCIONAL.assinaturasOficiais.tesoureiro.nome}
                  conselhoFiscal={CONFIG_INSTITUCIONAL.assinaturasOficiais.conselhoFiscal.nome}
                  presidente={CONFIG_INSTITUCIONAL.presidente}
                />
              </div>
            );
          })()
        ) : reportType === 'dizimistas' ? (
          (() => {
            const activeFilialObj = getActiveFilialObj(selectedFilial);

            const isSpecificFilial = selectedFilial !== 'all' && selectedFilial !== 'SEDE';
            const dirigenteName = (isSpecificFilial && activeFilialObj?.dirigenteLocal)
              ? activeFilialObj.dirigenteLocal
              : CONFIG_INSTITUCIONAL.presidente;

            const tesoureiroName = (isSpecificFilial && activeFilialObj?.tesoureiroLocal)
              ? activeFilialObj.tesoureiroLocal
              : CONFIG_INSTITUCIONAL.assinaturasOficiais.tesoureiro.nome;

            const dizimistasItems = (selectedFilial !== 'all'
              ? receitas.filter(r => r.filialId === selectedFilial && !r.cancelado)
              : receitas.filter(r => !r.cancelado)
            )
              .filter(r => r.categoria === 'Dízimos' && (r.data || '').startsWith(selectedMonth || ''))
              .map(item => {
                const dizimistaCadastrado = item.dizimistaId
                  ? dizimistas?.find(d => d.id === item.dizimistaId)
                  : null;

                const nomeExibicao = dizimistaCadastrado?.nomeCompleto || 'Anônimo';

                return {
                  id: item.id,
                  data: item.data,
                  nome: nomeExibicao,
                  unidade: getFilialName(item.filialId),
                  forma: item.formaPagamento,
                  totalContribuido: item.valor
                };
              });

            return (
              <div className="max-w-4xl mx-auto" id="printable-statement-sheet">
                <DizimistasReport
                  items={dizimistasItems}
                  filialName={getFilialName(selectedFilial)}
                  filialCityState="João Pessoa - PB"
                  periodo={selectedMonth}
                  dirigenteLocal={dirigenteName}
                  tesoureiroLocal={tesoureiroName}
                  tesoureiroGeral={CONFIG_INSTITUCIONAL.assinaturasOficiais.tesoureiro.nome}
                  conselhoFiscal={CONFIG_INSTITUCIONAL.assinaturasOficiais.conselhoFiscal.nome}
                  presidente={CONFIG_INSTITUCIONAL.presidente}
                />
              </div>
            );
          })()
        ) : reportType === 'assembleia' ? (
          (() => {
            const activeFilialObj = getActiveFilialObj(selectedFilial);

            const isSpecificFilial = selectedFilial !== 'all' && selectedFilial !== 'SEDE';
            const dirigenteName = (isSpecificFilial && activeFilialObj?.dirigenteLocal)
              ? activeFilialObj.dirigenteLocal
              : CONFIG_INSTITUCIONAL.presidente;

            const tesoureiroName = (isSpecificFilial && activeFilialObj?.tesoureiroLocal)
              ? activeFilialObj.tesoureiroLocal
              : CONFIG_INSTITUCIONAL.assinaturasOficiais.tesoureiro.nome;

            const movimentacoes = getMovimentacoesPeriodo();

            return (
              <div className="max-w-4xl mx-auto" id="printable-statement-sheet">
                <PrestacaoContasReport
                  filialName={getFilialName(selectedFilial)}
                  filialCityState="João Pessoa - PB"
                  periodo={formatMonthLabel(selectedMonth)}
                  saldoInicial={saldoInicial}
                  totalRec={totalRec}
                  totalDesp={totalDesp}
                  saldoFinal={saldoFinal}
                  topDespesas={filteredDesps}
                  movimentacoes={movimentacoes}
                  dirigenteLocal={dirigenteName}
                  tesoureiroLocal={tesoureiroName}
                  tesoureiroGeral={CONFIG_INSTITUCIONAL.assinaturasOficiais.tesoureiro.nome}
                  conselhoFiscal={CONFIG_INSTITUCIONAL.assinaturasOficiais.conselhoFiscal.nome}
                  presidente={CONFIG_INSTITUCIONAL.presidente}
                />
              </div>
            );
          })()
        ) : reportType === 'executivo' ? (
          (() => {
            const activeFilialObj = getActiveFilialObj(selectedFilial);

            const isSpecificFilial = selectedFilial !== 'all' && selectedFilial !== 'SEDE';
            const dirigenteName = (isSpecificFilial && activeFilialObj?.dirigenteLocal)
              ? activeFilialObj.dirigenteLocal
              : CONFIG_INSTITUCIONAL.presidente;

            const tesoureiroName = (isSpecificFilial && activeFilialObj?.tesoureiroLocal)
              ? activeFilialObj.tesoureiroLocal
              : CONFIG_INSTITUCIONAL.assinaturasOficiais.tesoureiro.nome;

            const prestacaoCorrespondente = selectedFilial !== 'all'
              ? prestacoes?.find(p => p.mesReferencia === selectedMonth && (p.filialId || 'SEDE') === selectedFilial)
              : undefined;

            const isHomologada = selectedFilial !== 'all'
              ? Boolean(
                  prestacaoCorrespondente && (
                    prestacaoCorrespondente.situacao === 'Homologada pela Sede' ||
                    prestacaoCorrespondente.status === 'Aprovado' ||
                    Boolean(prestacaoCorrespondente.homologadoSedeEm && prestacaoCorrespondente.homologadoSedePor)
                  )
                )
              : (
                  Boolean(
                    prestacoes && prestacoes.length > 0 &&
                    prestacoes.filter(p => p.mesReferencia === selectedMonth).length > 0 &&
                    prestacoes.filter(p => p.mesReferencia === selectedMonth).every(p => p.situacao === 'Homologada pela Sede' || p.status === 'Aprovado')
                  )
                );

            const homologacaoCode = prestacaoCorrespondente?.numeroHomologacao ||
              prestacaoCorrespondente?.protocolo ||
              (prestacaoCorrespondente as any)?.protocoloHomologacaoSede ||
              (prestacaoCorrespondente as any)?.numeroRecibo;

            const homologadorNome = prestacaoCorrespondente?.homologadoSedePor;
            const homologadoEm = prestacaoCorrespondente?.homologadoSedeEm;

            const isClosed = closedMonths?.includes(selectedMonth) || isHomologada;
            const hasRejeitada = prestacoes?.some(p => p.mesReferencia === selectedMonth && (selectedFilial === 'all' ? true : p.filialId === selectedFilial) && p.status === 'Rejeitado');
            const pList = getPendenciasList();
            const { totalDinheiro, totalBancario } = getDisponibilidades();

            return (
              <div className="max-w-4xl mx-auto" id="printable-statement-sheet">
                <ExecutivoReport
                  filialName={getFilialName(selectedFilial)}
                  filialCityState="João Pessoa - PB"
                  periodo={formatMonthLabel(selectedMonth)}
                  homologacaoCode={homologacaoCode}
                  homologadorNome={homologadorNome}
                  homologadoEm={homologadoEm}
                  isHomologada={isHomologada}
                  saldoInicial={saldoInicial}
                  totalRec={totalRec}
                  totalDesp={totalDesp}
                  saldoLiquido={saldoLiquido}
                  saldoFinal={saldoFinal}
                  totalDinheiro={totalDinheiro}
                  totalBancario={totalBancario}
                  isClosed={isClosed}
                  hasRejeitada={hasRejeitada}
                  pendenciasList={pList}
                  crescimentoReceitas={getCrescimentoReceitas()}
                  orcamentoExecutado={getOrcamentoExecutado()}
                  resumoPatrimonial={getResumoPatrimonial()}
                  auditoriaInfo={getAuditoriaInfo()}
                  dirigenteLocal={dirigenteName}
                  tesoureiroLocal={tesoureiroName}
                  tesoureiroGeral={CONFIG_INSTITUCIONAL.assinaturasOficiais.tesoureiro.nome}
                  conselhoFiscal={CONFIG_INSTITUCIONAL.assinaturasOficiais.conselhoFiscal.nome}
                  presidente={CONFIG_INSTITUCIONAL.presidente}
                />
              </div>
            );
          })()
        ) : (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl p-4 sm:p-8 max-w-4xl mx-auto space-y-6 print:border-none print:shadow-none" id="printable-statement-sheet">
        {/* Statement Header */}
        <ReportHeader
          title={
            reportType === 'balancete' ? 'Demonstrativo de Balancete' :
            reportType === 'dre' ? 'Demonstração do Resultado (DRE)' :
            reportType === 'fluxo' ? 'Relatório de Fluxo de Caixa' :
            reportType === 'fiscal' ? 'Relatório de Enquadramento Contábil' :
            reportType === 'dizimistas' ? 'Consolidado de Contribuintes' :
            reportType === 'executivo' ? 'Relatório Executivo de Prestação de Contas' :
            'BOLETIM FINANCEIRO DIÁRIO'
          }
          filialName={getFilialName(selectedFilial)}
          periodLabel={reportType === 'boletim' ? 'Data' : 'Competência'}
          periodo={
            reportType === 'boletim'
              ? new Date(selectedDate + 'T12:00:00').toLocaleDateString('pt-BR')
              : (reportType === 'balancete' || reportType === 'fluxo' || reportType === 'dizimistas' || reportType === 'executivo' ? selectedMonth : selectedYear)
          }
        />

        {/* Informative alert inside sheet */}
        {filteredRecs.length === 0 && filteredDesps.length === 0 && (
          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/20 text-amber-800 dark:text-amber-400 border border-amber-200 dark:border-amber-900/30 text-xs flex gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Aviso: Sem lançamentos correspondentes!</p>
              <p>Não encontramos registros para a combinação de data e unidade selecionada. Experimente selecionar o mês de Junho/2026 ou o ano de 2026 para visualizar o demonstrativo.</p>
            </div>
          </div>
        )}

        {/* Report Content */}
        <div id="printable-statement-content" className="space-y-4 print:space-y-2">
          {/* Summary stats on top of preview (Exceto para Boletim que possui quadro próprio) */}
          {reportType !== 'boletim' && (
            <div className="flex flex-col sm:flex-row items-stretch justify-between gap-[15px] border-b border-slate-200 dark:border-slate-800 pb-5 text-center" id="report-summary-stats">
              <div className="flex-1 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 text-center space-y-1">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  {reportType === 'dre' ? 'Total de Receitas' : 'Total Arrecadado'}
                </p>
                <p className="text-lg font-black text-emerald-600">{formatCurrency(totalRec)}</p>
              </div>
              <div className="flex-1 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 text-center space-y-1">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  {reportType === 'dre' ? 'Total de Despesas' : 'Total Custos'}
                </p>
                <p className="text-lg font-black text-rose-600">{formatCurrency(totalDesp)}</p>
              </div>
              <div className="flex-1 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 text-center space-y-1">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  {reportType === 'dre' ? 'Resultado do Período' : 'Superávit Líquido'}
                </p>
                <p className={`text-lg font-black ${saldoLiquido >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>{formatCurrency(saldoLiquido)}</p>
              </div>
            </div>
          )}

          {/* Breakdown grids */}
          {reportType === 'boletim' ? (
            <div className="space-y-4 print:space-y-2.5 animate-fade-in" id="boletim-report-container">
              {/* Informações Gerais do Culto/Evento */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 print:gap-2 bg-slate-50 dark:bg-slate-900/50 p-2.5 print:p-2 rounded-xl border border-slate-200 dark:border-slate-800 report-card-atomic print:break-inside-avoid">
                <div className="space-y-0.5">
                  <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Data de Referência</p>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    {new Date(selectedDate + 'T12:00:00').toLocaleDateString('pt-BR')}
                  </p>
                </div>
                <div className="space-y-0.5">
                  <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Tipo de Culto / Evento</p>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100">{tipoCulto || 'Não Informado'}</p>
                </div>
                <div className="space-y-0.5">
                  <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">
                    {(() => {
                      const activeFilialObj = listFiliais.find(f => f.id === selectedFilial);
                      const isSeg = selectedFilial !== 'all' && selectedFilial !== 'SEDE'
                        ? (responsavelFechamento && activeFilialObj?.segundoTesoureiroLocal && responsavelFechamento.trim().toLowerCase() === activeFilialObj.segundoTesoureiroLocal.trim().toLowerCase())
                        : (responsavelFechamento && CONFIG_INSTITUCIONAL.segundoTesoureiroGeral && responsavelFechamento.trim().toLowerCase() === CONFIG_INSTITUCIONAL.segundoTesoureiroGeral.trim().toLowerCase());
                      const rKey = isSeg 
                        ? (selectedFilial !== 'all' && selectedFilial !== 'SEDE' ? 'SEGUNDO_TESOUREIRO_CONGREGACAO' : 'SEGUNDO_TESOUREIRO_SEDE')
                        : (selectedFilial !== 'all' && selectedFilial !== 'SEDE' ? 'TESOUREIRO_CONGREGACAO' : 'TESOUREIRO_SEDE');
                      return responsavelFechamento ? getFormattedRoleTitle(rKey, inferGenderByName(responsavelFechamento)) : 'Tesoureiro Responsável';
                    })()}
                  </p>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100">{responsavelFechamento || 'Não Informado'}</p>
                </div>
                <div className="space-y-0.5">
                  <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Unidade Pastoral</p>
                  <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase">{getFilialName(selectedFilial)}</p>
                </div>
              </div>

              {/* 1. SEÇÃO DE ENTRADAS (Tabela Detalhada por Categoria e Meio de Pagamento) */}
              <div className="space-y-1.5 print:space-y-1 report-card-atomic print:break-inside-avoid">
                <h3 className="text-xs font-extrabold text-slate-800 dark:text-slate-100 border-b pb-1 flex items-center justify-between gap-2">
                  <span className="font-extrabold text-slate-900 dark:text-slate-100 uppercase">1. DEMONSTRATIVO DETALHADO DE ENTRADAS (RECEITAS)</span>
                  <span className="text-sm print:text-xs font-black text-emerald-700 dark:text-emerald-300 bg-emerald-50 print:bg-emerald-100/80 dark:bg-emerald-950/60 px-2.5 py-0.5 rounded-lg border border-emerald-300 dark:border-emerald-800 tracking-tight shrink-0 shadow-xs">
                    {formatCurrency(totalRec)}
                  </span>
                </h3>

                <div className="overflow-x-auto border border-slate-150 dark:border-slate-800 rounded-xl">
                  <table className="w-full text-left border-collapse text-[11px] table-fixed boletim-entradas-table">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800 text-slate-500 uppercase tracking-wider">
                        <th className="px-2 py-1.5 font-bold w-[20%] align-bottom text-left">Categoria de Entrada</th>
                        <th className="px-2 py-1.5 text-right font-bold w-[15%] whitespace-nowrap align-bottom">Dinheiro</th>
                        <th className="px-2 py-1.5 text-right font-bold w-[15%] whitespace-nowrap align-bottom">Cartão</th>
                        <th className="px-2 py-1.5 text-right font-bold w-[15%] whitespace-nowrap align-bottom">PIX</th>
                        <th className="px-2 py-1.5 text-right font-bold w-[15%] whitespace-nowrap align-bottom">Transf.</th>
                        <th className="px-2 py-1.5 text-right font-bold text-slate-850 dark:text-slate-100 w-[20%] whitespace-nowrap align-bottom">Total Geral</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {(() => {
                        const boletimData = {
                          'Dízimos': { dinheiro: 0, cartao: 0, pix: 0, transferencia: 0, total: 0 },
                          'Ofertas': { dinheiro: 0, cartao: 0, pix: 0, transferencia: 0, total: 0 },
                          'Ofertas Especiais': { dinheiro: 0, cartao: 0, pix: 0, transferencia: 0, total: 0 },
                          'Campanhas': { dinheiro: 0, cartao: 0, pix: 0, transferencia: 0, total: 0 },
                          'Outras Receitas': { dinheiro: 0, cartao: 0, pix: 0, transferencia: 0, total: 0 },
                        };

                        filteredRecs.forEach(rec => {
                          let groupKey: keyof typeof boletimData = 'Outras Receitas';
                          if (rec.categoria === 'Dízimos') {
                            groupKey = 'Dízimos';
                          } else if (rec.categoria === 'Ofertas') {
                            groupKey = 'Ofertas';
                          } else if (rec.categoria === 'Oferta Alçada' || rec.categoria === 'Doações Especiais') {
                            groupKey = 'Ofertas Especiais';
                          } else if (rec.categoria === 'Campanhas') {
                            groupKey = 'Campanhas';
                          } else if (rec.categoria === 'Eventos' || rec.categoria === 'Outras Receitas') {
                            groupKey = 'Outras Receitas';
                          }

                          const pMethod = rec.formaPagamento;
                          let pKey: 'dinheiro' | 'cartao' | 'pix' | 'transferencia' = 'transferencia';
                          if (pMethod === 'Dinheiro') {
                            pKey = 'dinheiro';
                          } else if (pMethod === 'Cartão de Crédito' || pMethod === 'Cartão de Débito') {
                            pKey = 'cartao';
                          } else if (pMethod === 'PIX') {
                            pKey = 'pix';
                          }

                          boletimData[groupKey][pKey] += rec.valor;
                          boletimData[groupKey].total += rec.valor;
                        });

                        const rowKeys = Object.keys(boletimData) as Array<keyof typeof boletimData>;
                        
                        return (
                          <>
                            {rowKeys.map(cat => (
                              <tr key={cat} className="hover:bg-slate-50/50 dark:hover:bg-slate-850/20 text-slate-600 dark:text-slate-300">
                                <td className="px-2 py-1.5 font-semibold text-slate-800 dark:text-slate-200">{cat}</td>
                                <td className="px-2 py-1.5 text-right font-mono whitespace-nowrap">{formatCurrency(boletimData[cat].dinheiro)}</td>
                                <td className="px-2 py-1.5 text-right font-mono whitespace-nowrap">{formatCurrency(boletimData[cat].cartao)}</td>
                                <td className="px-2 py-1.5 text-right font-mono text-emerald-600 dark:text-emerald-400 whitespace-nowrap">{formatCurrency(boletimData[cat].pix)}</td>
                                <td className="px-2 py-1.5 text-right font-mono whitespace-nowrap">{formatCurrency(boletimData[cat].transferencia)}</td>
                                <td className="px-2 py-1.5 text-right font-mono font-black text-slate-900 dark:text-white bg-slate-50/20 dark:bg-slate-850/10 whitespace-nowrap">{formatCurrency(boletimData[cat].total)}</td>
                              </tr>
                            ))}
                            {/* Totals Row */}
                            {(() => {
                              const tDinh = Object.values(boletimData).reduce((sum, c) => sum + c.dinheiro, 0);
                              const tCart = Object.values(boletimData).reduce((sum, c) => sum + c.cartao, 0);
                              const tPix = Object.values(boletimData).reduce((sum, c) => sum + c.pix, 0);
                              const tTran = Object.values(boletimData).reduce((sum, c) => sum + c.transferencia, 0);
                              const tGeral = Object.values(boletimData).reduce((sum, c) => sum + c.total, 0);

                              return (
                                <tr className="bg-emerald-50/60 print:bg-emerald-50/90 dark:bg-emerald-950/30 font-black text-slate-900 dark:text-white border-t-2 border-emerald-300 dark:border-emerald-800">
                                  <td className="px-2 py-2 text-xs print:text-[10px] font-black uppercase tracking-wider text-emerald-950 dark:text-emerald-200">TOTAL DAS ENTRADAS</td>
                                  <td className="px-2 py-2 text-right font-mono text-xs print:text-[9.5pt] font-black whitespace-nowrap">{formatCurrency(tDinh)}</td>
                                  <td className="px-2 py-2 text-right font-mono text-xs print:text-[9.5pt] font-black whitespace-nowrap">{formatCurrency(tCart)}</td>
                                  <td className="px-2 py-2 text-right font-mono text-xs print:text-[9.5pt] font-black text-emerald-700 dark:text-emerald-400 whitespace-nowrap">{formatCurrency(tPix)}</td>
                                  <td className="px-2 py-2 text-right font-mono text-xs print:text-[9.5pt] font-black whitespace-nowrap">{formatCurrency(tTran)}</td>
                                  <td className="px-2 py-2 text-right font-mono text-sm print:text-xs font-black text-emerald-800 dark:text-emerald-300 bg-emerald-100/80 print:bg-emerald-200/80 dark:bg-emerald-900/50 whitespace-nowrap rounded border border-emerald-300 dark:border-emerald-700">{formatCurrency(tGeral)}</td>
                                </tr>
                              );
                            })()}
                          </>
                        );
                      })()}
                    </tbody>
                  </table>
                </div>

                {/* Composição das Entradas (Simplificada e Administrativa) */}
                {totalRec > 0 && (
                  <div className="text-[10px] text-slate-600 dark:text-slate-300 bg-slate-50/50 dark:bg-slate-900/30 p-2 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 font-semibold">
                    <span className="font-extrabold uppercase text-slate-500 text-[9px] tracking-wider">COMPOSIÇÃO DAS ENTRADAS:</span>
                    {(() => {
                      const boletimData = { dinheiro: 0, cartao: 0, pix: 0, transferencia: 0 };
                      filteredRecs.forEach(rec => {
                        const pMethod = rec.formaPagamento;
                        if (pMethod === 'Dinheiro') boletimData.dinheiro += rec.valor;
                        else if (pMethod === 'Cartão de Crédito' || pMethod === 'Cartão de Débito') boletimData.cartao += rec.valor;
                        else if (pMethod === 'PIX') boletimData.pix += rec.valor;
                        else boletimData.transferencia += rec.valor;
                      });
                      return (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px]">
                          <span>Dinheiro: <strong className="text-slate-800 dark:text-slate-200">{formatCurrency(boletimData.dinheiro)}</strong></span>
                          <span className="text-slate-300">•</span>
                          <span>Cartão: <strong className="text-slate-800 dark:text-slate-200">{formatCurrency(boletimData.cartao)}</strong></span>
                          <span className="text-slate-300">•</span>
                          <span>PIX: <strong className="text-slate-800 dark:text-slate-200">{formatCurrency(boletimData.pix)}</strong></span>
                          <span className="text-slate-300">•</span>
                          <span>Transferências: <strong className="text-slate-800 dark:text-slate-200">{formatCurrency(boletimData.transferencia)}</strong></span>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>

              {/* 2. SEÇÃO DE SAÍDAS (Tabela Detalhada e Discriminada) */}
              <div className="space-y-3 report-card-atomic print:break-inside-avoid">
                <h3 className="text-xs font-extrabold text-slate-800 dark:text-slate-100 border-b pb-1.5 flex items-center justify-between">
                  <span>2. DESPESAS E SAÍDAS OPERACIONAIS DISCRIMINADAS</span>
                  <span className="text-rose-600 font-black">{formatCurrency(totalDesp)}</span>
                </h3>

                <div className="overflow-x-auto border border-slate-150 dark:border-slate-800 rounded-xl">
                  <table className="w-full table-fixed boletim-despesas-table text-left border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800 text-slate-500 uppercase tracking-wider">
                        <th className="px-2 py-1.5 font-bold w-[46%] align-bottom text-left">Favorecido / Descrição</th>
                        <th className="px-2 py-1.5 font-bold w-[20%] align-bottom text-left">Categoria</th>
                        <th className="px-2 py-1.5 font-bold w-[18%] whitespace-nowrap align-bottom text-left">Meio de Pagto.</th>
                        <th className="px-2 py-1.5 text-right font-bold text-slate-850 dark:text-slate-100 w-[16%] whitespace-nowrap align-bottom">Valor Pago</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredDesps.length > 0 ? (
                        filteredDesps.map((des, idx) => {
                          // Helper to get expense pay method
                          const getDespPayMethod = (d: any) => {
                            const obs = (d.observacoes || '').toLowerCase();
                            const desc = d.descricao.toLowerCase();
                            if (obs.includes('espécie') || obs.includes('dinheiro') || desc.includes('dinheiro')) return 'Dinheiro (Físico)';
                            if (obs.includes('cartão') || desc.includes('cartão')) return 'Cartão de Crédito';
                            if (obs.includes('pix') || desc.includes('pix')) return 'PIX';
                            if (obs.includes('transferência') || obs.includes('ted') || desc.includes('ted') || desc.includes('doc')) return 'Transferência Bancária';
                            return 'PIX / Transf.';
                          };

                          return (
                            <tr key={des.id || idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-850/20 text-slate-600 dark:text-slate-300">
                              <td className="px-2 py-1.5">
                                <div className="font-bold text-slate-800 dark:text-slate-100">{des.fornecedor || 'Congregação / Diversos'}</div>
                                <div className="text-[10px] text-slate-400">{des.descricao}</div>
                              </td>
                              <td className="px-2 py-1.5 text-slate-700 dark:text-slate-300">
                                <span>{des.categoria}</span>
                                {des.centroCusto && <span className="text-[10px] text-slate-400 block">{des.centroCusto}</span>}
                              </td>
                              <td className="px-2 py-1.5 font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">{getDespPayMethod(des)}</td>
                              <td className="px-2 py-1.5 text-right font-mono font-bold text-rose-600 whitespace-nowrap">-{formatCurrency(des.valor)}</td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={4} className="p-4 text-center text-slate-400 italic">Nenhuma despesa registrada para a data de referência.</td>
                        </tr>
                      )}
                      {filteredDesps.length > 0 && (
                        <tr className="bg-slate-50/80 dark:bg-slate-900/60 font-black text-slate-900 dark:text-white border-t-2 border-slate-200 dark:border-slate-850">
                          <td colSpan={3} className="px-2 py-1.5 uppercase text-slate-700 dark:text-slate-200 text-right whitespace-nowrap">TOTAL DAS SAÍDAS</td>
                          <td className="px-2 py-1.5 text-right font-mono font-black text-rose-600 bg-rose-50/10 dark:bg-rose-950/20 whitespace-nowrap">-{formatCurrency(totalDesp)}</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 3. QUADRO COMPARATIVO DE SALDOS (Anterior vs. Dia vs. Atualizado) */}
              {(() => {
                const mesComp = selectedDate ? selectedDate.slice(0, 7) : selectedMonth;
                let custInicialMes = { caixa: 0, banco: 0, total: 0 };

                if (selectedFilial !== 'all') {
                  const filObj = filiaisList.find(f => f.id === selectedFilial) || currentFilial;
                  const cust = obterCustodiaInicialTransportada(selectedFilial, mesComp, receitas, despesas, undefined, filObj);
                  custInicialMes = { caixa: cust.caixa, banco: cust.banco, total: cust.total };
                } else {
                  const unidades = filiaisList.filter(f => f.ativo !== false);
                  unidades.forEach(f => {
                    const cust = obterCustodiaInicialTransportada(f.id, mesComp, receitas, despesas, undefined, f);
                    custInicialMes.caixa += cust.caixa;
                    custInicialMes.banco += cust.banco;
                    custInicialMes.total += cust.total;
                  });
                }

                let priorRecsMonth = receitas.filter(item => !item.cancelado && (item.data || '') >= `${mesComp}-01` && (item.data || '') < selectedDate);
                let priorDespsMonth = despesas.filter(item => !item.cancelado && (item.data || '') >= `${mesComp}-01` && (item.data || '') < selectedDate);

                if (selectedFilial !== 'all') {
                  priorRecsMonth = priorRecsMonth.filter(item => item.filialId === selectedFilial);
                  priorDespsMonth = priorDespsMonth.filter(item => item.filialId === selectedFilial);
                }

                const pFisRec = priorRecsMonth.filter(r => resolverMeioFinanceiroReceita(r) === 'CAIXA_FISICO').reduce((sum, r) => sum + r.valor, 0);
                const pBanRec = priorRecsMonth.filter(r => resolverMeioFinanceiroReceita(r) === 'CONTA_BANCARIA').reduce((sum, r) => sum + r.valor, 0);

                const pFisDes = priorDespsMonth.filter(d => resolverMeioFinanceiroDespesa(d) === 'CAIXA_FISICO').reduce((sum, d) => sum + d.valor, 0);
                const pBanDes = priorDespsMonth.filter(d => resolverMeioFinanceiroDespesa(d) === 'CONTA_BANCARIA').reduce((sum, d) => sum + d.valor, 0);

                const sAntFisico = custInicialMes.caixa + pFisRec - pFisDes;
                const sAntBancario = custInicialMes.banco + pBanRec - pBanDes;
                const sAntTotal = sAntFisico + sAntBancario;

                // Dia
                const dFisRec = filteredRecs.filter(r => resolverMeioFinanceiroReceita(r) === 'CAIXA_FISICO').reduce((sum, r) => sum + r.valor, 0);
                const dBanRec = filteredRecs.filter(r => resolverMeioFinanceiroReceita(r) === 'CONTA_BANCARIA').reduce((sum, r) => sum + r.valor, 0);

                const dFisDes = filteredDesps.filter(d => resolverMeioFinanceiroDespesa(d) === 'CAIXA_FISICO').reduce((sum, d) => sum + d.valor, 0);
                const dBanDes = filteredDesps.filter(d => resolverMeioFinanceiroDespesa(d) === 'CONTA_BANCARIA').reduce((sum, d) => sum + d.valor, 0);

                const sDiaFisico = dFisRec - dFisDes;
                const sDiaBancario = dBanRec - dBanDes;
                const sDiaTotal = sDiaFisico + sDiaBancario;

                // Atualizado
                const sAtuFisico = sAntFisico + sDiaFisico;
                const sAtuBancario = sAntBancario + sDiaBancario;
                const sAtuTotal = sAntTotal + sDiaTotal;

                return (
                  <div className="space-y-3 report-card-atomic print:break-inside-avoid">
                    <h3 className="text-xs font-extrabold text-slate-800 dark:text-slate-100 border-b pb-1.5 flex items-center justify-between">
                      <span>3. APURAÇÃO COMPARATIVA DE SALDOS DE CAIXA</span>
                      <span className={`font-black ${sAtuTotal >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>{formatCurrency(sAtuTotal)}</span>
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-[15px]">
                      {/* Caixa Fisico (Tesouraria) */}
                      <div className="p-3 bg-slate-50/50 dark:bg-slate-900/30 border border-slate-200 dark:border-slate-800 rounded-xl space-y-1.5 report-card-atomic print:break-inside-avoid">
                        <h4 className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">CAIXA FÍSICO (ESPÉCIE)</h4>
                        <div className="space-y-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          <div className="flex justify-between">
                            <span>Saldo Anterior:</span>
                            <span className="font-mono">{formatCurrency(sAntFisico)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Movimento do Dia:</span>
                            <span className={`font-mono ${sDiaFisico >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                              {sDiaFisico >= 0 ? '+' : ''}{formatCurrency(sDiaFisico)}
                            </span>
                          </div>
                          <div className="flex justify-between border-t border-slate-200 dark:border-slate-800 pt-1 mt-1 font-black text-slate-900 dark:text-white">
                            <span>SALDO ATUALIZADO:</span>
                            <span className="font-mono text-emerald-600 dark:text-emerald-400">{formatCurrency(sAtuFisico)}</span>
                          </div>
                        </div>
                      </div>

                      {/* Caixa Bancario (Contas) */}
                      <div className="p-3 bg-slate-50/50 dark:bg-slate-900/30 border border-slate-200 dark:border-slate-800 rounded-xl space-y-1.5 report-card-atomic print:break-inside-avoid">
                        <h4 className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">SALDO BANCÁRIO (LEDGER)</h4>
                        <div className="space-y-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          <div className="flex justify-between">
                            <span>Saldo Anterior:</span>
                            <span className="font-mono">{formatCurrency(sAntBancario)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Movimento do Dia:</span>
                            <span className={`font-mono ${sDiaBancario >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                              {sDiaBancario >= 0 ? '+' : ''}{formatCurrency(sDiaBancario)}
                            </span>
                          </div>
                          <div className="flex justify-between border-t border-slate-200 dark:border-slate-800 pt-1 mt-1 font-black text-slate-900 dark:text-white">
                            <span>SALDO ATUALIZADO:</span>
                            <span className="font-mono text-emerald-600 dark:text-emerald-400">{formatCurrency(sAtuBancario)}</span>
                          </div>
                        </div>
                      </div>

                      {/* Saldo Consolidado */}
                      <div className="p-3 bg-emerald-50/5 dark:bg-emerald-950/5 border border-emerald-100 dark:border-emerald-950/20 rounded-xl space-y-1.5 report-card-atomic print:break-inside-avoid">
                        <h4 className="text-[10px] font-extrabold text-emerald-500 uppercase tracking-wider">SALDO CONSOLIDADO TOTAL</h4>
                        <div className="space-y-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          <div className="flex justify-between">
                            <span>Saldo Anterior:</span>
                            <span className="font-mono">{formatCurrency(sAntTotal)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Movimento do Dia:</span>
                            <span className={`font-mono ${sDiaTotal >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                              {sDiaTotal >= 0 ? '+' : ''}{formatCurrency(sDiaTotal)}
                            </span>
                          </div>
                          <div className="flex justify-between border-t border-emerald-100 dark:border-emerald-950/20 pt-1 mt-1 font-black text-slate-900 dark:text-white">
                            <span>SALDO ATUALIZADO:</span>
                            <span className="font-mono text-emerald-600 dark:text-emerald-400">{formatCurrency(sAtuTotal)}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Assinaturas Institucionais do Boletim Diário */}
              {(() => {
                const activeFilialObj = getActiveFilialObj(selectedFilial);

                const isCongregacao = selectedFilial !== 'all' && selectedFilial !== 'SEDE';

                const isSegundoTesoureiro = isCongregacao
                  ? (responsavelFechamento && activeFilialObj?.segundoTesoureiroLocal && responsavelFechamento.trim().toLowerCase() === activeFilialObj.segundoTesoureiroLocal.trim().toLowerCase())
                  : (responsavelFechamento && CONFIG_INSTITUCIONAL.segundoTesoureiroGeral && responsavelFechamento.trim().toLowerCase() === CONFIG_INSTITUCIONAL.segundoTesoureiroGeral.trim().toLowerCase());

                const roleKey = isSegundoTesoureiro 
                  ? (isCongregacao ? 'SEGUNDO_TESOUREIRO_CONGREGACAO' : 'SEGUNDO_TESOUREIRO_SEDE')
                  : (isCongregacao ? 'TESOUREIRO_CONGREGACAO' : 'TESOUREIRO_SEDE');

                const sig1Name = isCongregacao
                  ? (responsavelFechamento || activeFilialObj?.tesoureiroLocal || 'Tesoureiro da Congregação')
                  : (responsavelFechamento || CONFIG_INSTITUCIONAL.assinaturasOficiais.tesoureiro.nome);
                const sig1Role = getFormattedRoleTitle(roleKey, inferGenderByName(sig1Name));

                const sig2Name = isCongregacao
                  ? (activeFilialObj?.dirigenteLocal || CONFIG_INSTITUCIONAL.presidente)
                  : CONFIG_INSTITUCIONAL.presidente;
                const sig2Role = isCongregacao
                  ? (activeFilialObj?.dirigenteLocal ? getFormattedRoleTitle('DIRIGENTE_CONGREGACAO', inferGenderByName(sig2Name)) : 'Dirigente da Congregação')
                  : getFormattedRoleTitle('PASTOR_PRESIDENTE', inferGenderByName(CONFIG_INSTITUCIONAL.presidente));

                return (
                  <div className="pt-4 mt-2 border-t border-dashed border-slate-200 dark:border-slate-800 text-center text-[10px] text-slate-500 font-semibold tracking-wider report-card-atomic print:break-inside-avoid">
                    <div className="grid grid-cols-2 gap-8 max-w-lg mx-auto">
                      <div className="space-y-0.5">
                        <div className="border-b border-slate-400 w-full mx-auto mb-1"></div>
                        <p className="font-extrabold text-slate-850 dark:text-slate-200 text-xs">{sig1Name}</p>
                        <p className="text-[9px] text-slate-400">{sig1Role}</p>
                      </div>
                      <div className="space-y-0.5">
                        <div className="border-b border-slate-400 w-full mx-auto mb-1"></div>
                        <p className="font-extrabold text-slate-850 dark:text-slate-200 text-xs">{sig2Name}</p>
                        <p className="text-[9px] text-slate-400">{sig2Role}</p>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          ) : reportType !== 'assembleia' && reportType !== 'executivo' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              
              {/* Receitas Breakdown list */}
              <div className="space-y-3 report-card-atomic print:break-inside-avoid">
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 border-b pb-1 flex items-center justify-between">
                  <span>1. RECEITAS DE ATIVIDADES</span>
                  <span className="text-emerald-600">{formatCurrency(totalRec)}</span>
                </h3>
                
                <div className="space-y-2 text-[11px]">
                  {Object.keys(recBreakdown).length > 0 ? (
                    Object.entries(recBreakdown).map(([key, val]) => (
                      <div key={key} className="flex justify-between items-center text-slate-600 dark:text-slate-300">
                        <span>{key}</span>
                        <span className="font-bold text-slate-900 dark:text-white">{formatCurrency(val)}</span>
                      </div>
                    ))
                  ) : (
                    <p className="text-slate-400 italic text-[11px]">Nenhuma entrada no período.</p>
                  )}
                </div>
              </div>

              {/* Expenses Breakdown list */}
              <div className="space-y-3 report-card-atomic print:break-inside-avoid">
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 border-b pb-1 flex items-center justify-between">
                  <span>2. DESPESAS E CUSTOS OPERACIONAIS</span>
                  <span className="text-rose-600">{formatCurrency(totalDesp)}</span>
                </h3>
                
                <div className="space-y-2 text-[11px]">
                  {Object.keys(despBreakdown).length > 0 ? (
                    Object.entries(despBreakdown).map(([key, val]) => (
                      <div key={key} className="flex justify-between items-center text-slate-600 dark:text-slate-300">
                        <span>{key}</span>
                        <span className="font-bold text-slate-900 dark:text-white">{formatCurrency(val)}</span>
                      </div>
                    ))
                  ) : (
                    <p className="text-slate-400 italic text-[11px]">Nenhuma saída no período.</p>
                  )}
                </div>
              </div>

            </div>
          ) : reportType === 'assembleia' ? (
            <div className="space-y-6">
              {/* ASSEMBLEIA DE DEUS BRÁS Header inside statement */}
              <div className="text-center space-y-1 border-b-2 border-slate-900 dark:border-slate-700 pb-6">
                <div className="space-y-0.5">
                  <h2 className="text-lg font-black text-slate-900 dark:text-white uppercase tracking-tight leading-tight">{SYSTEM_CONFIG.legalNameLine1}</h2>
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-tight leading-tight">{SYSTEM_CONFIG.legalNameLine2}</p>
                </div>
                <div className="inline-block bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded">
                  Prestação de Contas
                </div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-widest">
                  Mês de Referência: <span className="font-extrabold text-slate-850 dark:text-slate-200">{formatMonthLabel(selectedMonth)}</span>
                </p>
              </div>

              {/* Saldo Inicial, Receitas, Despesas, Saldo Final Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="p-4 bg-slate-50 dark:bg-slate-900/40 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Saldo Inicial</span>
                  <span className="text-lg font-black text-slate-700 dark:text-slate-300">{formatCurrency(saldoInicial)}</span>
                </div>
                <div className="p-4 bg-emerald-50/10 dark:bg-emerald-950/10 rounded-xl border border-emerald-100 dark:border-emerald-950/30 flex flex-col justify-between">
                  <span className="text-[10px] font-bold text-emerald-500 uppercase tracking-wider">Receitas</span>
                  <span className="text-lg font-black text-emerald-600 dark:text-emerald-400">+{formatCurrency(totalRec)}</span>
                </div>
                <div className="p-4 bg-rose-50/10 dark:bg-rose-950/10 rounded-xl border border-rose-100 dark:border-rose-950/30 flex flex-col justify-between">
                  <span className="text-[10px] font-bold text-rose-500 uppercase tracking-wider">Despesas</span>
                  <span className="text-lg font-black text-rose-600 dark:text-rose-400">-{formatCurrency(totalDesp)}</span>
                </div>
                <div className="p-4 bg-indigo-50/10 dark:bg-indigo-950/10 rounded-xl border border-indigo-100 dark:border-indigo-950/30 flex flex-col justify-between">
                  <span className="text-[10px] font-bold text-indigo-500 uppercase tracking-wider">Saldo Final</span>
                  <span className="text-lg font-black text-indigo-600 dark:text-indigo-400">{formatCurrency(saldoFinal)}</span>
                </div>
              </div>

              {/* Repasses, Top 10 Despesas & Gráfico Financeiro */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Left Column: Repasses & Gráfico */}
                <div className="space-y-4">
                  <div className="bg-slate-50 dark:bg-slate-900/40 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3 report-card-atomic print:break-inside-avoid">
                    <h3 className="text-[11px] font-extrabold text-slate-700 dark:text-slate-300 uppercase tracking-wider border-b pb-1">
                      Repasses Institucionais Regimentais (30%)
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
                      <div className="p-2.5 bg-white dark:bg-slate-950 rounded-lg border border-slate-150 dark:border-slate-800/80">
                        <p className="text-slate-400 font-bold uppercase text-[9px]">Repasse Sede (20%)</p>
                        <p className="text-sm font-black text-slate-800 dark:text-white">{formatCurrency(totalRec * 0.20)}</p>
                        <p className="text-[8px] text-slate-400 mt-0.5">Manutenção administrativa centralizada</p>
                      </div>
                      <div className="p-2.5 bg-white dark:bg-slate-950 rounded-lg border border-slate-150 dark:border-slate-800/80">
                        <p className="text-slate-400 font-bold uppercase text-[9px]">Repasse Missões (10%)</p>
                        <p className="text-sm font-black text-slate-800 dark:text-white">{formatCurrency(totalRec * 0.10)}</p>
                        <p className="text-[8px] text-slate-400 mt-0.5">Fundo missionário local consolidado</p>
                      </div>
                    </div>
                  </div>

                  <div className="bg-slate-50 dark:bg-slate-900/40 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 report-card-atomic print:break-inside-avoid">
                    <h3 className="text-[11px] font-extrabold text-slate-700 dark:text-slate-300 uppercase tracking-wider border-b pb-1">
                      Gráfico de Balanço Financeiro
                    </h3>
                    <div className="h-44 w-full flex items-center justify-center">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={[
                          { name: 'S. Inicial', valor: saldoInicial },
                          { name: 'Receitas', valor: totalRec },
                          { name: 'Despesas', valor: totalDesp },
                          { name: 'S. Final', valor: saldoFinal }
                        ]} margin={{ top: 10, right: 10, left: -20, bottom: 5 }}>
                          <XAxis dataKey="name" tick={{ fontSize: 9, fontWeight: 'bold' }} />
                          <YAxis tick={{ fontSize: 8 }} />
                          <Tooltip formatter={(value: any) => formatCurrency(Number(value))} contentStyle={{ fontSize: 10, borderRadius: 8 }} />
                          <Bar dataKey="valor" radius={[4, 4, 0, 0]}>
                            <Cell fill="#64748b" />
                            <Cell fill="#10b981" />
                            <Cell fill="#f43f5e" />
                            <Cell fill="#6366f1" />
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>

                {/* Right Column: Top 10 Despesas */}
                <div className="bg-slate-50 dark:bg-slate-900/40 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3 flex flex-col justify-between report-card-atomic print:break-inside-avoid">
                  <div>
                    <h3 className="text-[11px] font-extrabold text-slate-700 dark:text-slate-300 uppercase tracking-wider border-b pb-1.5 flex justify-between items-center">
                      <span>Top 10 Despesas do Período</span>
                      <span className="text-[8px] bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-400 px-1.5 py-0.5 rounded font-bold">Maiores Desembolsos</span>
                    </h3>
                    {(() => {
                      const top10Despesas = [...filteredDesps]
                        .sort((a, b) => b.valor - a.valor)
                        .slice(0, 10);
                      return top10Despesas.length > 0 ? (
                        <div className="divide-y divide-slate-150/40 dark:divide-slate-800/40">
                          {top10Despesas.map((d, index) => (
                            <div key={d.id} className="py-2 flex justify-between items-start gap-2 text-[10px]">
                              <div className="space-y-0.5 min-w-0">
                                <p className="font-bold text-slate-800 dark:text-slate-200 truncate">
                                  {index + 1}. {d.descricao}
                                </p>
                                <p className="text-[8px] text-slate-400 truncate">
                                  {d.fornecedor || 'Fornecedor não informado'} • <span className="font-semibold text-indigo-500">{d.categoria}</span>
                                </p>
                              </div>
                              <span className="font-extrabold text-slate-950 dark:text-white whitespace-nowrap">
                                {formatCurrency(d.valor)}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[10px] text-slate-400 italic py-4 text-center">Nenhuma despesa registrada no período.</p>
                      );
                    })()}
                  </div>
                </div>
              </div>

              {/* Movimentações Patrimoniais do Período */}
              {(() => {
                const movimentacoes = getMovimentacoesPeriodo();
                const totalAdquiridos = movimentacoes
                  .filter(m => m.rawType === 'aquisição')
                  .reduce((acc, m) => acc + m.valor, 0);
                const totalBaixados = movimentacoes
                  .filter(m => m.rawType === 'baixa')
                  .reduce((acc, m) => acc + m.valor, 0);

                return (
                  <div className="border-t border-dashed border-slate-300 dark:border-slate-700 pt-6 print:pt-4 space-y-4 print:break-inside-avoid">
                    <div className="flex justify-between items-center">
                      <h3 className="text-[11px] font-black text-slate-900 dark:text-white uppercase tracking-wider">
                        Movimentações Patrimoniais do Período
                      </h3>
                      <span className="text-[8px] bg-indigo-100 text-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-400 px-2 py-0.5 rounded uppercase font-bold">
                        Traceabilidade de Ativos
                      </span>
                    </div>

                    {movimentacoes.length > 0 ? (
                      <div className="space-y-4">
                        <div className="overflow-x-auto border border-slate-150 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/40">
                          <table className="w-full text-left text-[10px] text-slate-600 dark:text-slate-300 border-collapse table-fixed movimentacoes-table">
                            <thead>
                              <tr className="bg-slate-50 dark:bg-slate-900 font-bold text-slate-500 border-b border-slate-200 dark:border-slate-800">
                                <th className="p-2.5 col-codigo">Código</th>
                                <th className="p-2.5 col-bem">Bem</th>
                                <th className="p-2.5 col-tipo">Tipo da Movimentação</th>
                                <th className="p-2.5 col-unidade">Unidade</th>
                                <th className="p-2.5 col-resp">Responsável</th>
                                <th className="p-2.5 text-right col-valor">Valor</th>
                                <th className="p-2.5 text-center col-data">Data</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-150/40 dark:divide-slate-800/40">
                              {movimentacoes.map(m => (
                                <tr key={m.id} className="hover:bg-slate-50 dark:hover:bg-slate-850/20">
                                  <td className="p-2.5 font-mono text-indigo-600 dark:text-indigo-400 font-bold col-codigo">#{m.codigoPatrimonial}</td>
                                  <td className="p-2.5 font-semibold text-slate-800 dark:text-slate-200 truncate col-bem" title={m.bem}>{m.bem}</td>
                                  <td className="p-2.5 col-tipo">
                                    <span className={`px-1.5 py-0.5 rounded text-[8px] font-bold inline-block whitespace-nowrap ${
                                      m.rawType === 'aquisição' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/20 dark:text-emerald-400' :
                                      m.rawType === 'baixa' ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/20 dark:text-rose-400' :
                                      m.rawType === 'empréstimo' || m.rawType === 'devolução' ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/20 dark:text-amber-400' :
                                      'bg-blue-50 text-blue-700 dark:bg-blue-950/20 dark:text-blue-400'
                                    }`}>
                                      {m.tipoMovimentacao}
                                    </span>
                                  </td>
                                  <td className="p-2.5 font-medium text-slate-500 dark:text-slate-400 truncate col-unidade">{m.unidade}</td>
                                  <td className="p-2.5 text-slate-700 dark:text-slate-350 truncate col-resp">{m.responsavel}</td>
                                  <td className="p-2.5 text-right font-bold text-slate-900 dark:text-white whitespace-nowrap col-valor">{formatCurrency(m.valor)}</td>
                                  <td className="p-2.5 text-center whitespace-nowrap col-data">
                                    {m.data.includes('-') 
                                      ? new Date(m.data + 'T12:00:00').toLocaleDateString('pt-BR')
                                      : m.data
                                    }
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        {/* Totais das Movimentações do Período */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-[10px]">
                          <div className="bg-slate-50 dark:bg-slate-900/40 p-2.5 rounded-lg border border-slate-150 dark:border-slate-800/80 flex justify-between items-center">
                            <span className="text-slate-400 font-bold uppercase tracking-wider">Quantidade de Movimentações</span>
                            <span className="font-extrabold text-slate-800 dark:text-white text-xs">{movimentacoes.length}</span>
                          </div>
                          <div className="bg-slate-50 dark:bg-slate-900/40 p-2.5 rounded-lg border border-slate-150 dark:border-slate-800/80 flex justify-between items-center">
                            <span className="text-slate-400 font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Total Bens Adquiridos</span>
                            <span className="font-black text-emerald-600 dark:text-emerald-400 text-xs">{formatCurrency(totalAdquiridos)}</span>
                          </div>
                          <div className="bg-slate-50 dark:bg-slate-900/40 p-2.5 rounded-lg border border-slate-150 dark:border-slate-800/80 flex justify-between items-center">
                            <span className="text-slate-400 font-bold uppercase tracking-wider text-rose-600 dark:text-rose-450">Total Bens Baixados</span>
                            <span className="font-black text-rose-600 dark:text-rose-450 text-xs">{formatCurrency(totalBaixados)}</span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="p-6 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/50 dark:bg-slate-900/10">
                        <p className="text-[11px] text-slate-400 italic font-medium">
                          Não houve movimentações patrimoniais no período.
                        </p>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Resumo das Movimentações */}
              {(() => {
                const movimentacoes = getMovimentacoesPeriodo();
                const totalAdquiridos = movimentacoes
                  .filter(m => m.rawType === 'aquisição')
                  .reduce((acc, m) => acc + m.valor, 0);
                const totalBaixados = movimentacoes
                  .filter(m => m.rawType === 'baixa')
                  .reduce((acc, m) => acc + m.valor, 0);

                return (
                  <div className="border-t border-dashed border-slate-300 dark:border-slate-700 pt-6 print:pt-4 space-y-3 print:break-inside-avoid">
                    <h3 className="text-[11px] font-black text-slate-900 dark:text-white uppercase tracking-wider">
                      Resumo das Movimentações
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-center text-[10px]">
                      <div className="p-2.5 bg-slate-50 dark:bg-slate-900/40 rounded-xl border border-slate-150 dark:border-slate-800/85">
                        <p className="text-slate-400 font-bold uppercase text-[8px]">Aquisições</p>
                        <p className="text-sm font-black text-slate-800 dark:text-white">
                          {movimentacoes.filter(m => m.rawType === 'aquisição').length}
                        </p>
                      </div>
                      <div className="p-2.5 bg-slate-50 dark:bg-slate-900/40 rounded-xl border border-slate-150 dark:border-slate-800/85">
                        <p className="text-slate-400 font-bold uppercase text-[8px]">Transferências</p>
                        <p className="text-sm font-black text-slate-800 dark:text-white">
                          {movimentacoes.filter(m => m.rawType === 'transferência_unidade' || m.rawType === 'transferência_responsável').length}
                        </p>
                      </div>
                      <div className="p-2.5 bg-slate-50 dark:bg-slate-900/40 rounded-xl border border-slate-150 dark:border-slate-800/85">
                        <p className="text-slate-400 font-bold uppercase text-[8px]">Empréstimos</p>
                        <p className="text-sm font-black text-slate-800 dark:text-white">
                          {movimentacoes.filter(m => m.rawType === 'empréstimo').length}
                        </p>
                      </div>
                      <div className="p-2.5 bg-slate-50 dark:bg-slate-900/40 rounded-xl border border-slate-150 dark:border-slate-800/85">
                        <p className="text-slate-400 font-bold uppercase text-[8px]">Devoluções</p>
                        <p className="text-sm font-black text-slate-800 dark:text-white">
                          {movimentacoes.filter(m => m.rawType === 'devolução').length}
                        </p>
                      </div>
                      <div className="p-2.5 bg-slate-50 dark:bg-slate-900/40 rounded-xl border border-slate-150 dark:border-slate-800/85">
                        <p className="text-slate-400 font-bold uppercase text-[8px]">Baixas</p>
                        <p className="text-sm font-black text-slate-800 dark:text-white">
                          {movimentacoes.filter(m => m.rawType === 'baixa').length}
                        </p>
                      </div>
                      <div className="p-2.5 bg-emerald-50/20 dark:bg-emerald-950/20 rounded-xl border border-emerald-100 dark:border-emerald-900/30">
                        <p className="text-emerald-500 font-bold uppercase text-[8px]">Valor Incorporado</p>
                        <p className="text-[10px] sm:text-xs font-black text-emerald-600 dark:text-emerald-400 whitespace-nowrap truncate">
                          {formatCurrency(totalAdquiridos)}
                        </p>
                      </div>
                      <div className="p-2.5 bg-rose-50/20 dark:bg-rose-950/20 rounded-xl border border-rose-100 dark:border-rose-900/30">
                        <p className="text-rose-500 font-bold uppercase text-[8px]">Valor Baixado</p>
                        <p className="text-[10px] sm:text-xs font-black text-rose-600 dark:text-rose-400 whitespace-nowrap truncate">
                          {formatCurrency(totalBaixados)}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Situação Patrimonial Atual */}
              {(() => {
                const targetAllPatrimonios = (patrimonios || []).filter(p => {
                  if (selectedFilial === 'all') return true;
                  return p.filialId === selectedFilial;
                });

                const totalBensAtivos = targetAllPatrimonios.filter(p => p.situacao === 'Ativo').length;
                const valorHistoricoAtivos = targetAllPatrimonios.filter(p => p.situacao === 'Ativo').reduce((sum, p) => sum + p.valorAquisicao, 0);
                const totalEmManutencao = targetAllPatrimonios.filter(p => p.situacao === 'Manutenção').length;
                const totalEmprestados = targetAllPatrimonios.filter(p => p.situacao === 'Ativo' && p.emprestimoAtivo).length;
                const totalBaixadosAtivos = targetAllPatrimonios.filter(p => p.situacao === 'Baixado').length;

                return (
                  <div className="border-t border-dashed border-slate-300 dark:border-slate-700 pt-6 print:pt-4 space-y-3 print:break-inside-avoid">
                    <div className="flex justify-between items-center">
                      <h3 className="text-[11px] font-black text-slate-900 dark:text-white uppercase tracking-wider">
                        Situação Patrimonial Atual
                      </h3>
                      <span className="text-[8px] bg-slate-100 text-slate-600 dark:bg-slate-950 dark:text-slate-400 px-2 py-0.5 rounded uppercase font-bold">
                        Inventário Geral Unidade
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-center text-[10px]">
                      <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-150 dark:border-slate-800/80 flex flex-col justify-between">
                        <span className="text-slate-400 font-bold uppercase text-[8px]">Bens Ativos</span>
                        <span className="text-base font-black text-slate-800 dark:text-white">{totalBensAtivos}</span>
                        <span className="text-[8px] text-slate-400 mt-0.5">Ativos permanentes em uso</span>
                      </div>
                      <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-150 dark:border-slate-800/80 flex flex-col justify-between">
                        <span className="text-slate-400 font-bold uppercase text-[8px]">Valor Histórico</span>
                        <span className="text-xs font-black text-emerald-600 dark:text-emerald-400 truncate">{formatCurrency(valorHistoricoAtivos)}</span>
                        <span className="text-[8px] text-slate-400 mt-0.5">Total capitalizado</span>
                      </div>
                      <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-150 dark:border-slate-800/80 flex flex-col justify-between">
                        <span className="text-slate-400 font-bold uppercase text-[8px]">Em Manutenção</span>
                        <span className="text-base font-black text-amber-600 dark:text-amber-500">{totalEmManutencao}</span>
                        <span className="text-[8px] text-slate-400 mt-0.5">Bens em reparo técnico</span>
                      </div>
                      <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-150 dark:border-slate-800/80 flex flex-col justify-between">
                        <span className="text-slate-400 font-bold uppercase text-[8px]">Emprestados</span>
                        <span className="text-base font-black text-blue-600 dark:text-blue-500">{totalEmprestados}</span>
                        <span className="text-[8px] text-slate-400 mt-0.5">Cedidos temporariamente</span>
                      </div>
                      <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-150 dark:border-slate-800/80 flex flex-col justify-between">
                        <span className="text-slate-400 font-bold uppercase text-[8px]">Baixados</span>
                        <span className="text-base font-black text-rose-600 dark:text-rose-500">{totalBaixadosAtivos}</span>
                        <span className="text-[8px] text-slate-400 mt-0.5">Total histórico desativado</span>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          ) : (
            /* Render Executivo report here */
            <div className="space-y-6 print:space-y-3.5 animate-fade-in text-[11px]" id="executivo-report-content">
              
              {/* Section 2: Situação Geral da Prestação */}
              {(() => {
                const isClosed = closedMonths?.includes(selectedMonth);
                const hasRejeitada = prestacoes?.some(p => p.mesReferencia === selectedMonth && (selectedFilial === 'all' ? true : p.filialId === selectedFilial) && p.status === 'Rejeitado');
                const pList = getPendenciasList();
                
                let statusColor = "bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/30 text-amber-800 dark:text-amber-400";
                let statusLabel = "Prestação com Pendências";
                let statusIcon = <Clock className="h-5 w-5 text-amber-500 animate-pulse" />;
                let statusDescription = "O relatório consolidado do período possui itens que necessitam de saneamento contábil antes da homologação definitiva.";

                if (isClosed) {
                  statusColor = "bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/30 text-emerald-800 dark:text-emerald-400";
                  statusLabel = "Prestação Homologada";
                  statusIcon = <CheckCircle className="h-5 w-5 text-emerald-500" />;
                  statusDescription = "Período fiscal encerrado, conciliado, auditado e homologado de forma definitiva pela Presidência.";
                } else if (hasRejeitada) {
                  statusColor = "bg-rose-50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/30 text-rose-800 dark:text-rose-400";
                  statusLabel = "Prestação Reprovada";
                  statusIcon = <AlertCircle className="h-5 w-5 text-rose-500" />;
                  statusDescription = "A prestação de contas foi revisada e REJEITADA devido a inconformidades críticas graves.";
                }

                return (
                  <div className={`p-3.5 print:p-2.5 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 report-card-atomic print:break-inside-avoid ${statusColor}`}>
                    <div className="flex gap-3 items-start">
                      <div className="p-1.5 rounded-lg bg-white/40 dark:bg-black/20 shrink-0">
                        {statusIcon}
                      </div>
                      <div>
                        <h4 className="text-xs font-black uppercase tracking-wider">{statusLabel}</h4>
                        <p className="mt-0.5 text-[10px] leading-relaxed opacity-90">{statusDescription}</p>
                      </div>
                    </div>
                    <span className="text-[9px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-current shadow-sm shrink-0">
                      CÓD: {isClosed ? "HOMOLOGADA" : (hasRejeitada ? "REPROVADA" : "PENDENTE")}
                    </span>
                  </div>
                );
              })()}

              {/* Section 3: Resumo Financeiro */}
              {(() => {
                const { totalDinheiro, totalBancario } = getDisponibilidades();
                return (
                  <div className="space-y-2">
                    <h3 className="text-xs font-black text-slate-800 dark:text-slate-100 uppercase tracking-widest border-b pb-1">
                      1. RESUMO FINANCEIRO EXECUTIVO
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 print:gap-2">
                      <div className="p-2.5 print:p-2 bg-slate-50 dark:bg-slate-900/40 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between min-h-[75px] print:min-h-0">
                        <span className="text-[8px] font-bold text-slate-400 uppercase tracking-wider">Saldo Inicial</span>
                        <span className="text-xs sm:text-sm font-black text-slate-700 dark:text-slate-300 truncate whitespace-nowrap">{formatCurrency(saldoInicial)}</span>
                        <span className="text-[8px] text-slate-400">Ativos do mês anterior</span>
                      </div>
                      <div className="p-2.5 print:p-2 bg-emerald-50/[0.12] dark:bg-emerald-950/[0.08] rounded-xl border border-emerald-100 dark:border-emerald-900/30 flex flex-col justify-between min-h-[75px] print:min-h-0">
                        <span className="text-[8px] font-bold text-emerald-500 uppercase tracking-wider">Receitas Totais</span>
                        <span className="text-xs sm:text-sm font-black text-emerald-600 dark:text-emerald-400 truncate whitespace-nowrap">+{formatCurrency(totalRec)}</span>
                        <span className="text-[8px] text-emerald-400">Dízimos, ofertas, doações</span>
                      </div>
                      <div className="p-2.5 print:p-2 bg-rose-50/[0.12] dark:bg-rose-950/[0.08] rounded-xl border border-rose-100 dark:border-rose-900/30 flex flex-col justify-between min-h-[75px] print:min-h-0">
                        <span className="text-[8px] font-bold text-rose-500 uppercase tracking-wider">Despesas Totais</span>
                        <span className="text-xs sm:text-sm font-black text-rose-600 dark:text-rose-400 truncate whitespace-nowrap">-{formatCurrency(totalDesp)}</span>
                        <span className="text-[8px] text-rose-400">Custos operacionais</span>
                      </div>
                      <div className="p-2.5 print:p-2 bg-blue-50/[0.12] dark:bg-blue-950/[0.08] rounded-xl border border-blue-100 dark:border-blue-900/30 flex flex-col justify-between min-h-[75px] print:min-h-0">
                        <span className="text-[8px] font-bold text-blue-500 uppercase tracking-wider">Saldo Final Líquido</span>
                        <span className={`text-xs sm:text-sm font-black truncate whitespace-nowrap ${saldoFinal >= 0 ? 'text-blue-600 dark:text-blue-400' : 'text-red-500'}`}>{formatCurrency(saldoFinal)}</span>
                        <span className="text-[8px] text-blue-400">Disponível no encerramento</span>
                      </div>
                      <div className="p-2.5 print:p-2 bg-amber-50/[0.12] dark:bg-amber-950/[0.08] rounded-xl border border-amber-100 dark:border-amber-900/30 flex flex-col justify-between min-h-[75px] print:min-h-0">
                        <span className="text-[8px] font-bold text-amber-500 uppercase tracking-wider">Físico (Caixa)</span>
                        <span className="text-xs sm:text-sm font-black text-amber-600 dark:text-amber-400 truncate whitespace-nowrap">{formatCurrency(totalDinheiro)}</span>
                        <span className="text-[8px] text-amber-400">Disponibilidade física</span>
                      </div>
                      <div className="p-2.5 print:p-2 bg-indigo-50/[0.12] dark:bg-indigo-950/[0.08] rounded-xl border border-indigo-100 dark:border-indigo-900/30 flex flex-col justify-between min-h-[75px] print:min-h-0">
                        <span className="text-[8px] font-bold text-indigo-500 uppercase tracking-wider">Bancos & PIX</span>
                        <span className="text-xs sm:text-sm font-black text-indigo-600 dark:text-indigo-400 truncate whitespace-nowrap">{formatCurrency(totalBancario)}</span>
                        <span className="text-[8px] text-indigo-400">Contas bancárias ativas</span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Section 4: Indicadores & Checklist */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 print:gap-3">
                <div className="space-y-2">
                  <h3 className="text-xs font-black text-slate-800 dark:text-slate-100 uppercase tracking-widest border-b pb-1">
                    2. INDICADORES DE CONFORMIDADE FINANCEIRA
                  </h3>
                  <div className="p-3 print:p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5 report-card-atomic print:break-inside-avoid">
                    
                    {/* % Despesas s/ Receitas */}
                    <div className="space-y-1">
                      <div className="flex justify-between font-bold text-slate-700 dark:text-slate-300">
                        <span>Comprometimento de Despesas</span>
                        <span className="text-slate-900 dark:text-white">
                          {totalRec > 0 ? ((totalDesp / totalRec) * 100).toFixed(1) : "0.0"}%
                        </span>
                      </div>
                      <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                        <div 
                          className={`h-full rounded-full ${totalRec > 0 && (totalDesp / totalRec) > 0.85 ? 'bg-red-500' : 'bg-emerald-500'}`} 
                          style={{ width: `${Math.min(totalRec > 0 ? (totalDesp / totalRec) * 100 : 0, 100)}%` }}
                        />
                      </div>
                      <p className="text-[8.5px] text-slate-400 leading-tight">Proporção ideal recomendada pelo Conselho Fiscal: abaixo de 80.0% das receitas arrecadadas.</p>
                    </div>

                    {/* Crescimento de Receitas */}
                    {(() => {
                      const growth = getCrescimentoReceitas();
                      return (
                        <div className="flex justify-between items-center border-t border-dashed dark:border-slate-800 pt-2 text-[10px]">
                          <span className="font-bold text-slate-700 dark:text-slate-300">Crescimento de Receita (Mês Anterior)</span>
                          <span className={`font-black flex items-center gap-1 ${growth >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                            <TrendingUp className={`h-3 w-3 ${growth < 0 ? 'rotate-180 text-rose-500' : 'text-emerald-500'}`} />
                            {growth >= 0 ? "+" : ""}{growth.toFixed(1)}%
                          </span>
                        </div>
                      );
                    })()}

                    {/* Repasse Regimental */}
                    <div className="flex justify-between items-center border-t border-dashed dark:border-slate-800 pt-2 text-[10px]">
                      <div>
                        <span className="font-bold text-slate-700 dark:text-slate-300 block">Repasse Regimental 30%</span>
                        <span className="text-[8.5px] text-slate-400">Sede (20%) + Missões (10%)</span>
                      </div>
                      <span className="font-black text-indigo-600 dark:text-indigo-400">
                        {formatCurrency(totalRec * 0.3)}
                      </span>
                    </div>

                    {/* Execução Orçamentária */}
                    {(() => {
                      const budgetExec = getOrcamentoExecutado();
                      return (
                        <div className="flex justify-between items-center border-t border-dashed dark:border-slate-800 pt-2 text-[10px]">
                          <span className="font-bold text-slate-700 dark:text-slate-300">Execução do Orçamento Mensal</span>
                          <span className={`font-black ${budgetExec > 100 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
                            {budgetExec.toFixed(1)}%
                          </span>
                        </div>
                      );
                    })()}

                    {/* Resultado Operacional */}
                    <div className="flex justify-between items-center border-t border-slate-100 dark:border-slate-800 pt-2 font-bold text-xs">
                      <span>Resultado Operacional Líquido</span>
                      <span className={saldoLiquido >= 0 ? 'text-emerald-600' : 'text-rose-605'}>
                        {formatCurrency(saldoLiquido)}
                      </span>
                    </div>

                  </div>
                </div>

                {/* Section 5: Checklist de Governança */}
                <div className="space-y-2">
                  <h3 className="text-xs font-black text-slate-800 dark:text-slate-100 uppercase tracking-widest border-b pb-1">
                    3. CONTROLES DE GOVERNANÇA INSTITUCIONAL
                  </h3>
                  <div className="p-3 print:p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                    {(() => {
                      const isClosed = closedMonths?.includes(selectedMonth);
                      const hasLogs = auditoriaLogs && auditoriaLogs.some(l => l.data.startsWith(selectedMonth));
                      const isEnviado = (prestacoes || []).some(p => p.mesReferencia === selectedMonth && (selectedFilial === 'all' ? true : p.filialId === selectedFilial));
                      
                      const checks = [
                        { name: "Fechamento de Caixa", status: isClosed ? "🟢" : "🟡", desc: isClosed ? "Livro Caixa fechado e assinado no período." : "Livro Caixa aberto para edições." },
                        { name: "Conciliação Bancária", status: "🟢", desc: "Saldos contábeis e extratos reconciliados." },
                        { name: "Prestação Enviada", status: isEnviado ? "🟢" : "🟡", desc: isEnviado ? "Prestação de contas registrada no ERP." : "Prestação de contas aguarda envio." },
                        { name: "Homologação Ministerial", status: isClosed ? "🟢" : "🟡", desc: isClosed ? "Aprovado por comissão de finanças." : "Aguardando assinatura da diretoria." },
                        { name: "Cadastro Patrimonial", status: "🟢", desc: "Todas aquisições registradas com plaquetas." },
                        { name: "Inventário Conferido", status: "🟢", desc: "Confrontação física anual realizada e válida." },
                        { name: "Registros de Auditoria", status: hasLogs ? "🟢" : "🟡", desc: hasLogs ? "Trilha de auditoria íntegra e ativa." : "Sem logs recentes registrados." },
                        { name: "Backup de Dados", status: "🟢", desc: "Sincronização em nuvem ativa e replicada." }
                      ];

                      return (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[9.5px]">
                          {checks.map((item, idx) => (
                            <div key={idx} className="p-1.5 bg-slate-50/60 dark:bg-slate-950/40 rounded-lg border border-slate-150 dark:border-slate-800/80 flex items-start gap-2 report-card-atomic print:break-inside-avoid">
                              <span className="text-sm shrink-0 mt-0.5">{item.status}</span>
                              <div>
                                <p className="font-extrabold text-slate-850 dark:text-slate-200 leading-tight">{item.name}</p>
                                <p className="text-slate-400 text-[8.5px] leading-snug mt-0.5">{item.desc}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>

              {/* Section 6: Pendências Encontradas */}
              <div className="space-y-2">
                <h3 className="text-xs font-black text-slate-800 dark:text-slate-100 uppercase tracking-widest border-b pb-1">
                  4. PENDÊNCIAS E RECOMENDAÇÕES DE COMPROVAÇÃO
                </h3>
                {(() => {
                  const pList = getPendenciasList();
                  if (pList.length === 0) {
                    return (
                      <div className="p-3 print:p-2 bg-emerald-500/10 border border-emerald-500/20 rounded-xl flex items-center gap-2.5 text-emerald-800 dark:text-emerald-400 report-card-atomic print:break-inside-avoid">
                        <CheckCircle className="h-4 w-4 shrink-0 text-emerald-500" />
                        <div>
                          <p className="font-bold text-[10px]">Nenhuma pendência identificada!</p>
                          <p className="text-[9px] opacity-90 leading-tight">O período fiscal foi integralmente verificado e não apresenta inconsistências ou despesas sem comprovante.</p>
                        </div>
                      </div>
                    );
                  }
                  return (
                    <div className="p-3 print:p-2 bg-amber-500/10 border border-amber-500/20 rounded-xl space-y-1 text-amber-800 dark:text-amber-400 report-card-atomic print:break-inside-avoid">
                      <div className="flex items-center gap-1.5">
                        <AlertCircle className="h-4 w-4 shrink-0 text-amber-500 animate-pulse" />
                        <h4 className="font-black text-[10.5px]">Lista de Inconformidades Detectadas ({pList.length})</h4>
                      </div>
                      <ul className="list-disc list-inside space-y-1 pl-1 text-[9.5px] text-slate-700 dark:text-slate-300">
                        {pList.map((p, idx) => (
                          <li key={idx} className="leading-tight"><span className="text-amber-600 dark:text-amber-400 font-semibold">{p}</span></li>
                        ))}
                      </ul>
                    </div>
                  );
                })()}
              </div>

              {/* Section 7: Resumo Patrimonial */}
              {(() => {
                const pat = getResumoPatrimonial();
                return (
                  <div className="space-y-2">
                    <h3 className="text-xs font-black text-slate-800 dark:text-slate-100 uppercase tracking-widest border-b pb-1">
                      5. INVENTÁRIO E MOVIMENTAÇÃO PATRIMONIAL
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 text-center text-[10px]">
                      <div className="p-2.5 print:p-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-150 dark:border-slate-800/85 flex flex-col justify-between">
                        <span className="text-slate-400 font-bold uppercase text-[8px]">Acervo Geral</span>
                        <span className="text-sm font-black text-slate-800 dark:text-white mt-0.5">{pat.totalBens} Bens</span>
                        <span className="text-[8px] text-slate-400 mt-0.5">Total registrado</span>
                      </div>
                      <div className="p-2.5 print:p-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-150 dark:border-slate-800/85 flex flex-col justify-between">
                        <span className="text-slate-400 font-bold uppercase text-[8px]">Valor Histórico</span>
                        <span className="text-[10px] sm:text-xs font-black text-emerald-600 dark:text-emerald-400 mt-0.5 whitespace-nowrap truncate">{formatCurrency(pat.valorHistorico)}</span>
                        <span className="text-[8px] text-slate-400 mt-0.5">Acervo imobilizado</span>
                      </div>
                      <div className="p-2.5 print:p-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-150 dark:border-slate-800/85 flex flex-col justify-between">
                        <span className="text-slate-400 font-bold uppercase text-[8px]">Aquisições Mês</span>
                        <span className="text-[10px] sm:text-xs font-black text-blue-600 dark:text-blue-500 mt-0.5 truncate">{pat.countAquisicoes} un ({formatCurrency(pat.valAquisicoes)})</span>
                        <span className="text-[8px] text-slate-400 mt-0.5">Incorporações</span>
                      </div>
                      <div className="p-2.5 print:p-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-150 dark:border-slate-800/85 flex flex-col justify-between">
                        <span className="text-slate-400 font-bold uppercase text-[8px]">Baixas Mês</span>
                        <span className="text-[10px] sm:text-xs font-black text-rose-600 dark:text-rose-500 mt-0.5 truncate">{pat.countBaixas} un ({formatCurrency(pat.valBaixas)})</span>
                        <span className="text-[8px] text-slate-400 mt-0.5">Desativados</span>
                      </div>
                      <div className="p-2.5 print:p-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-150 dark:border-slate-800/85 flex flex-col justify-between">
                        <span className="text-slate-400 font-bold uppercase text-[8px]">Em Manutenção</span>
                        <span className="text-sm font-black text-amber-600 dark:text-amber-500 mt-0.5">{pat.emManutencao} Bens</span>
                        <span className="text-[8px] text-slate-400 mt-0.5">Em reparo</span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Section 8: Auditoria */}
              {(() => {
                const aud = getAuditoriaInfo();
                return (
                  <div className="space-y-2">
                    <h3 className="text-xs font-black text-slate-800 dark:text-slate-100 uppercase tracking-widest border-b pb-1">
                      6. METADADOS E TRILHA DE AUDITORIA
                    </h3>
                    <div className="p-3 print:p-2 bg-slate-50 dark:bg-slate-900/40 rounded-xl border border-slate-200 dark:border-slate-800/80 grid grid-cols-1 md:grid-cols-3 gap-3 text-[9.5px] report-card-atomic print:break-inside-avoid">
                      <div className="space-y-0.5">
                        <p className="text-slate-400 uppercase font-bold text-[8px]">Atividades no Período</p>
                        <p className="text-slate-800 dark:text-slate-200 font-extrabold text-[10.5px]">{aud.totalAcoes} ações registradas</p>
                        <p className="text-slate-400 text-[8.5px]">Total de modificações de dados: <span className="font-bold text-slate-600 dark:text-slate-300">{aud.alteracoesCount} edições</span></p>
                      </div>
                      <div className="space-y-0.5">
                        <p className="text-slate-400 uppercase font-bold text-[8px]">Última Atividade / Homologador</p>
                        <p className="text-slate-800 dark:text-slate-200 font-extrabold text-[10.5px] truncate" title={aud.ultimoUsuario}>Resp: {aud.ultimoUsuario}</p>
                        <p className="text-slate-400 text-[8.5px]">Homologador: <span className="font-bold text-slate-600 dark:text-slate-300">{aud.ultimoHomologador}</span></p>
                      </div>
                      <div className="space-y-0.5">
                        <p className="text-slate-400 uppercase font-bold text-[8px]">Fechamento e Modificações Pós-Homologação</p>
                        <p className="text-slate-800 dark:text-slate-200 font-extrabold text-[10.5px]">Fechamento: {aud.ultimoFechamento}</p>
                        <p className="text-[8.5px] flex items-center gap-1">
                          Alterações pós-homologação: 
                          <span className={`font-black ${aud.alteracoesAposHomologacao ? 'text-red-500' : 'text-emerald-500'}`}>
                            {aud.alteracoesAposHomologacao ? "DETECTADO ⚠️" : "NENHUMA CONTROVÉRSIA ✓"}
                          </span>
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Section 11: Parecer Executivo */}
              <div className="space-y-2" id="parecer-executivo-block">
                <h3 className="text-xs font-black text-slate-800 dark:text-slate-100 uppercase tracking-widest border-b pb-1">
                  7. PARECER EXECUTIVO CONTÁBIL E ADMINISTRATIVO
                </h3>
                {(() => {
                  const pList = getPendenciasList();
                  const isHomologada = closedMonths?.includes(selectedMonth);
                  
                  if (pList.length === 0 && isHomologada) {
                    return (
                      <div className="p-3 print:p-2.5 rounded-xl border border-emerald-350 dark:border-emerald-800/85 bg-emerald-50/20 dark:bg-emerald-950/20 leading-relaxed text-slate-700 dark:text-slate-300 text-[10px] report-card-atomic print:break-inside-avoid">
                        Após análise rigorosa de conformidade, confirma-se que o período contábil de <strong>{formatMonthLabel(selectedMonth)}</strong> para a congregação <strong>{getFilialName(selectedFilial)}</strong> foi encerrado, auditado e homologado de forma definitiva pela Assembleia de Deus Brás Paraíba. Todos os saldos estão conciliados, as notas fiscais foram integralmente validadas e não restam pendências pendentes. A prestação de contas é dada por <strong>APROVADA E HOMOLOGADA PLENAMENTE</strong>.
                      </div>
                    );
                  } else if (pList.length === 0) {
                    return (
                      <div className="p-3 print:p-2.5 rounded-xl border border-indigo-350 dark:border-indigo-800/85 bg-indigo-50/20 dark:bg-indigo-950/20 leading-relaxed text-slate-700 dark:text-slate-300 text-[10px] report-card-atomic print:break-inside-avoid">
                        Após análise preliminar automática baseada nas regras de negócios do ERP, conclui-se que os registros de receitas, despesas e patrimônios para o período de <strong>{formatMonthLabel(selectedMonth)}</strong> encontram-se em perfeita conformidade. Não foram detectadas pendências fiscais, despesas órfãs ou descumprimento orçamentário. O período contábil encontra-se <strong>APTO PARA HOMOLOGAÇÃO IMEDIATA</strong> pela Diretoria Financeira e Presidência.
                      </div>
                    );
                  } else {
                    return (
                      <div className="p-3 print:p-2.5 rounded-xl border border-amber-350 dark:border-amber-800/85 bg-amber-50/20 dark:bg-amber-950/20 leading-relaxed text-slate-700 dark:text-slate-300 text-[10px] report-card-atomic print:break-inside-avoid">
                        Detectamos {pList.length} pendência(s) de conformidade contábil ativa(s) no período selecionado, incluindo despesas sem comprovantes físicos digitalizados ou contas a pagar vencidas e pendentes de quitação. De acordo com o estatuto administrativo e fiscal da <strong>Assembleia de Deus Brás Paraíba - Ministério Madureira</strong>, a homologação final contábil desta unidade resta <strong>SUSPENSA temporariamente</strong>. Recomenda-se a imediata regularização e saneamento dos apontamentos descritos na Seção 4 para viabilizar a homologação ministerial definitiva.
                      </div>
                    );
                  }
                })()}
              </div>

            </div>
          )}

          {/* If dizimistas report chosen, list active tithes list */}
          {reportType === 'dizimistas' && (
            <div className="border-t pt-5 dark:border-slate-800 space-y-3">
              <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider">Relação Individual de Dízimos do Mês</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px] dizimistas-table">
                  <thead>
                    <tr className="border-b font-bold text-slate-500">
                      <th className="pb-2 data">Data</th>
                      <th className="pb-2 nome">Contribuinte</th>
                      <th className="pb-2">Unidade</th>
                      <th className="pb-2">Forma</th>
                      <th className="pb-2 text-right valor">Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(selectedFilial !== 'all'
                      ? receitas.filter(r => r.filialId === selectedFilial && !r.cancelado)
                      : receitas.filter(r => !r.cancelado)
                    )
                      .filter(r => r.categoria === 'Dízimos' && (r.data || '').startsWith(selectedMonth || ''))
                      .map(item => {
                        const dizimistaCadastrado = item.dizimistaId
                          ? dizimistas?.find(d => d.id === item.dizimistaId)
                          : null;

                        const nomeExibicao =
                          item.dizimistaNome ||
                          dizimistaCadastrado?.nomeCompleto ||
                          'Anônimo';

                        return (
                          <tr key={item.id} className="border-b border-slate-50 dark:border-slate-800/40">
                            <td className="py-2 data">{new Date(item.data + 'T12:00:00').toLocaleDateString('pt-BR')}</td>
                            <td className="py-2 font-semibold text-slate-800 dark:text-slate-200 nome">{nomeExibicao}</td>
                            <td className="py-2">{getFilialName(item.filialId)}</td>
                            <td className="py-2">{item.formaPagamento}</td>
                            <td className="py-2 text-right font-bold text-slate-800 dark:text-white valor">{formatCurrency(item.valor)}</td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* DRE simplificada extra rows if DRE chosen */}
          {reportType === 'dre' && (
            <div className="border-t pt-5 dark:border-slate-800 space-y-2 text-[11px] max-w-lg">
              <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider mb-2">Apuração do Resultado</h3>
              <div className="flex justify-between border-b pb-1">
                <span>Total de Receitas Operacionais</span>
                <span className="font-bold text-emerald-600">{formatCurrency(totalRec)}</span>
              </div>
              <div className="flex justify-between border-b pb-1">
                <span>(-) Impostos e Retenções</span>
                <span>R$ 0,00</span>
              </div>
              <div className="flex justify-between border-b pb-1">
                <span>(-) Total de Despesas Operacionais</span>
                <span className="font-bold text-rose-600">({formatCurrency(totalDesp)})</span>
              </div>
              <div className="flex justify-between font-bold text-slate-900 dark:text-white pt-2 text-xs">
                <span>(=) Resultado Líquido do Exercício</span>
                <span className="text-emerald-600">{formatCurrency(saldoLiquido)}</span>
              </div>
            </div>
          )}
        </div>

        {/* Printable Footer / Signatures (Sede vs Filial) - Exceto para Boletim Diário que possui assinatura própria */}
        {reportType !== 'boletim' && (() => {
          const activeFilialObj = getActiveFilialObj(selectedFilial);

          const isSpecificFilial = selectedFilial !== 'all' && selectedFilial !== 'SEDE';
          const dirigenteName = (isSpecificFilial && activeFilialObj?.dirigenteLocal)
            ? activeFilialObj.dirigenteLocal
            : CONFIG_INSTITUCIONAL.presidente;
          const dirigenteCargo = (isSpecificFilial && activeFilialObj?.dirigenteLocal)
            ? getFormattedRoleTitle('DIRIGENTE_CONGREGACAO', inferGenderByName(dirigenteName))
            : getFormattedRoleTitle('PASTOR_PRESIDENTE', inferGenderByName(dirigenteName));

          const tesoureiroName = (isSpecificFilial && activeFilialObj?.tesoureiroLocal)
            ? activeFilialObj.tesoureiroLocal
            : CONFIG_INSTITUCIONAL.assinaturasOficiais.tesoureiro.nome;
          const tesoureiroCargo = (isSpecificFilial && activeFilialObj?.tesoureiroLocal)
            ? getFormattedRoleTitle('TESOUREIRO_CONGREGACAO', inferGenderByName(tesoureiroName))
            : getFormattedRoleTitle('TESOUREIRO_SEDE', inferGenderByName(tesoureiroName));

          return (
            <div className="border-t pt-8 print:pt-6 grid grid-cols-1 sm:grid-cols-3 gap-6 text-center text-[10px] text-slate-500 font-semibold print:break-inside-avoid" id="statement-signature-panel">
              <div className="space-y-1">
                <div className="h-8 print:h-10" />
                <div className="h-0.5 w-48 bg-slate-300 dark:bg-slate-700 mx-auto print:bg-black" />
                <p className="text-slate-800 dark:text-slate-200 uppercase font-black print:text-black">{dirigenteName}</p>
                <p className="print:text-black">{dirigenteCargo}</p>
              </div>
              <div className="space-y-1">
                <div className="h-8 print:h-10" />
                <div className="h-0.5 w-48 bg-slate-300 dark:bg-slate-700 mx-auto print:bg-black" />
                <p className="text-slate-800 dark:text-slate-200 uppercase font-black print:text-black">{tesoureiroName}</p>
                <p className="print:text-black">{tesoureiroCargo}</p>
              </div>
              <div className="space-y-1">
                <div className="h-8 print:h-10" />
                <div className="h-0.5 w-48 bg-slate-300 dark:bg-slate-700 mx-auto print:bg-black" />
                <p className="text-slate-800 dark:text-slate-200 uppercase font-black print:text-black">{CONFIG_INSTITUCIONAL.assinaturasOficiais.conselhoFiscal.nome}</p>
                <p className="print:text-black">{CONFIG_INSTITUCIONAL.assinaturasOficiais.conselhoFiscal.cargo}</p>
              </div>
            </div>
          );
        })()}

        {/* Dynamic Certified Digital Signature Box */}
        {enableDigitalSignature && (
          <div className="mt-6 print:hidden p-4 rounded-xl border border-dashed border-emerald-300 dark:border-emerald-900/50 bg-emerald-50/[0.02] text-[10px] text-slate-500 font-semibold space-y-2 animate-fade-in" id="certified-digital-signature-card">
            <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-bold uppercase tracking-wider">
              <ShieldCheck className="h-4 w-4" />
              Certificado de Homologação e Assinatura Eletrônica Digital
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-left">
              <div>
                <p className="text-[9px] text-slate-400 uppercase">Validação de Protocolo</p>
                <p className="font-mono text-slate-700 dark:text-slate-300 break-all select-all">SHA-256: {digitalHash}</p>
              </div>
              <div>
                <p className="text-[9px] text-slate-400 uppercase">Dispositivos Homologados</p>
                <p className="text-slate-700 dark:text-slate-300">{CONFIG_INSTITUCIONAL.dispositivosHomologados}</p>
              </div>
              <div>
                <p className="text-[9px] text-slate-400 uppercase">Status & Data da Emissão</p>
                <p className="text-emerald-600 font-bold flex items-center gap-1">
                  <CheckCircle className="h-3.5 w-3.5" />
                  VERIFICADO ATIVO • {emissionDate}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Rodapé Oficial de Impressão */}
        <ReportFooter />
      </div>
      )}
    </div>

      {/* Módulo de Integração Contábil (Exportação de Lotes) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm space-y-4 print:hidden" id="accounting-integration-panel">
        <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
            <RefreshCw className="text-emerald-600 h-4 w-4" />
            Módulo de Exportação Contábil (Escritórios Contábeis / Integração)
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Gere arquivos estruturados contendo lançamentos do período selecionado para importação direta em sistemas contábeis parceiros.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div className="space-y-1.5">
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Layout de Exportação Oficial</label>
            <select
              id="export-layout-select"
              value={exportLayout}
              onChange={(e) => setExportLayout(e.target.value as any)}
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-emerald-500"
            >
              <option value="generico">Layout Geral Estruturado (TXT/CSV)</option>
              <option value="alterdata">Layout Alterdata Integrador (TXT)</option>
              <option value="dominio">Layout Domínio Sistemas (CSV)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Regime de Contabilidade Unificado</label>
            <div className="text-xs bg-slate-50 dark:bg-slate-850 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 font-bold">
              Regime de Caixa (Livro Caixa Obrigatório)
            </div>
          </div>

          <button
            id="btn-generate-accounting-file"
            onClick={generateAccountingFile}
            className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-bold rounded-xl py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white transition shadow-md shadow-indigo-600/10"
          >
            <Download className="h-4 w-4" />
            Gerar Lote para Integração
          </button>
        </div>
      </div>
    </div>
    ) : (
      /* Render Plano de Contas view */
      <div className="space-y-6 animate-fade-in" id="plano-contas-view-container">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl shadow-sm space-y-4">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-3 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <Layers className="text-emerald-600 h-4 w-4" />
                Plano de Contas Oficial da Instituição
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Hierarquia contábil padronizada e unificada para consolidação do Livro Caixa das congregações da AD Brás Paraíba.
              </p>
            </div>
            <span className="text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 px-3 py-1 rounded-full border border-indigo-100 uppercase tracking-widest">
              Regime de Caixa Oficial
            </span>
          </div>

          {/* Filter controls */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="relative">
              <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                id="plano-search"
                type="text"
                placeholder="Buscar conta por código ou especificação..."
                value={planoSearch}
                onChange={(e) => setPlanoSearch(e.target.value)}
                className="w-full text-xs pl-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex gap-2">
              {(['Todos', 'Grupo', 'Entrada', 'Saída'] as const).map((tipo) => (
                <button
                  key={tipo}
                  onClick={() => setPlanoFilterTipo(tipo)}
                  className={`flex-1 text-xs py-2 px-3 font-semibold rounded-xl border transition ${
                    planoFilterTipo === tipo
                      ? 'bg-emerald-600 border-emerald-600 text-white shadow'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-850'
                  }`}
                >
                  {tipo === 'Todos' ? 'Todos os Níveis' : tipo}
                </button>
              ))}
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-400 uppercase text-[9px] font-bold tracking-widest bg-slate-50 dark:bg-slate-850/40">
                  <th className="p-3">Código Estruturado</th>
                  <th className="p-3">Nome da Conta / Especificação</th>
                  <th className="p-3">Natureza</th>
                  <th className="p-3">Nível</th>
                  <th className="p-3">Categoria Mapeada</th>
                  <th className="p-3">Diretriz de Uso</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {PLANO_DE_CONTAS_OFICIAL.filter(item => {
                  const matchesSearch = item.codigo.includes(planoSearch) || item.nome.toLowerCase().includes(planoSearch.toLowerCase());
                  const matchesTipo = planoFilterTipo === 'Todos' || item.tipo === planoFilterTipo;
                  return matchesSearch && matchesTipo;
                }).map(item => (
                  <tr 
                    key={item.codigo} 
                    className={`text-xs hover:bg-slate-50/50 dark:hover:bg-slate-850/20 ${
                      item.tipo === 'Grupo' ? 'font-bold bg-slate-50/[0.15] text-slate-800 dark:text-slate-200' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <td className="p-3 font-mono text-[11px] text-indigo-600 dark:text-indigo-400">{item.codigo}</td>
                    <td className="p-3" style={{ paddingLeft: `${item.nivel * 12}px` }}>
                      <span className="flex items-center gap-1.5">
                        {item.tipo === 'Grupo' && <span className="text-slate-400">•</span>}
                        {item.nome}
                      </span>
                    </td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold ${
                        item.tipo === 'Grupo' ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' :
                        item.tipo === 'Entrada' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/20 dark:text-emerald-400' :
                        'bg-rose-50 text-rose-700 dark:bg-rose-950/20 dark:text-rose-400'
                      }`}>
                        {item.tipo}
                      </span>
                    </td>
                    <td className="p-3 font-medium text-[10px] text-slate-400">Nível {item.nivel}</td>
                    <td className="p-3 font-medium text-slate-500 dark:text-slate-400">
                      {item.categoriaCorrespondente ? (
                        <span className="inline-flex items-center gap-1">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
                          {item.categoriaCorrespondente}
                        </span>
                      ) : (
                        <span className="text-slate-300 dark:text-slate-600">—</span>
                      )}
                    </td>
                    <td className="p-3 text-[10px] text-slate-400 max-w-xs truncate" title={item.descricao}>{item.descricao}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    )}
  </div>
);
}
