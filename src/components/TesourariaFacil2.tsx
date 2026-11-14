import React, { useState } from 'react';
import { 
  User, Filial, Receita, Despesa, ContaPagar, PrestacaoContas, Patrimonio, Dizimista, AberturaFinanceiraUnidade,
  TransferenciaCustodia, SessaoApuracaoCulto, MeioFinanceiro
} from '../types';
import { 
  calcularPosicaoFinanceiraSegregada, 
  validarDisponibilidadeCustodia,
  validarTransferenciaCustodia,
  isCompetenciaFechada,
  isReceitaIsentaRepasse,
  round2
} from '../utils/financeiroSegregado';
import {
  can,
  canAccessTab,
  canDevolverPrestacao,
  Permission
} from '../lib/permissions';
import { 
  PiggyBank, Receipt, Coins, ArrowUpRight, ArrowDownRight, 
  Clock, CheckCircle2, ShieldAlert, Sparkles, Building2, 
  Calendar, PlusCircle, Check, X, Eye, FileText, ChevronRight,
  AlertTriangle, BookOpen, Landmark, Percent, RefreshCw, Info, Lock,
  Paperclip, BarChart3, Church, ArrowRight, ShieldCheck, CheckCheck,
  Wallet, ArrowLeftRight, HelpCircle, Box, CalendarDays, ChevronUp, ChevronDown, Shield,
  Camera, AlertCircle, Upload
} from 'lucide-react';

export type ModalType = 
  | 'RECEBER' 
  | 'PAGAR' 
  | 'CONTAS_PAGAR' 
  | 'PRESTACAO' 
  | 'COMPROVANTES' 
  | 'ENVELOPES' 
  | 'APURAR_CULTO' 
  | 'SUPRIR_CAIXA' 
  | 'TRANSFERENCIA_SEDE' 
  | 'PATRIMONIO' 
  | 'AJUDA'
  | null;

interface TesourariaFacil2Props {
  currentUser: User;
  currentFilial: Filial;
  filiais: Filial[];
  receitas: Receita[];
  despesas: Despesa[];
  contasPagar: ContaPagar[];
  prestacoes: PrestacaoContas[];
  patrimonios: Patrimonio[];
  dizimistas: Dizimista[];
  aberturas: AberturaFinanceiraUnidade[];
  closedMonths?: string[];
  transferenciasCustodia?: TransferenciaCustodia[];
  sessoesCulto?: SessaoApuracaoCulto[];
  isHydratingAberturas: boolean;
  initialModal?: ModalType;
  onModalChange?: (modal: ModalType) => void;
  onAddReceita: (rec: any) => Promise<void>;
  onAddDespesa: (desp: any) => Promise<any>;
  onAddTransferenciaCustodia?: (tr: Omit<TransferenciaCustodia, 'id' | 'criadoEm' | 'criadoPor'>) => Promise<any>;
  onAddSessaoCulto?: (s: Omit<SessaoApuracaoCulto, 'id' | 'criadoEm' | 'criadoPor'>) => Promise<any>;
  onAddContaPagar: (conta: any) => Promise<void>;
  onAddDizimista: (diz: any) => Promise<any>;
  onPayContaPagar: (id: string, forma?: string, meio?: MeioFinanceiro) => Promise<void>;
  onAddPrestacao: (pr: any) => Promise<void>;
  onDarCienciaDirigente?: (id: string) => Promise<void>;
  onDevolverPrestacao?: (id: string, motivo: string) => Promise<void>;
  onAddPatrimonio: (pat: any) => Promise<any>;
  onUpdatePatrimonio: (id: string, updates: any) => Promise<void>;
  onSwitchToErpCompleto: () => void;
  onNavigateTab: (tab: string) => void;
}

export default function TesourariaFacil2({
  currentUser,
  currentFilial,
  filiais,
  receitas,
  despesas,
  contasPagar,
  prestacoes,
  patrimonios,
  dizimistas,
  aberturas,
  closedMonths = [],
  transferenciasCustodia = [],
  sessoesCulto = [],
  onAddReceita,
  onAddDespesa,
  onAddTransferenciaCustodia,
  onAddSessaoCulto,
  onAddContaPagar,
  onPayContaPagar,
  onAddPrestacao,
  onDarCienciaDirigente,
  onDevolverPrestacao,
  onNavigateTab
}: TesourariaFacil2Props) {
  void filiais;
  void patrimonios;
  void dizimistas;
  void onAddContaPagar;

  // Competência selecionada (padrão 2026-11 estabilizado)
  const [selectedMes, setSelectedMes] = useState<string>('2026-11');
  const [dataSelecionada, setDataSelecionada] = useState<string>('2026-11-11');
  const [isChecklistCollapsed, setIsChecklistCollapsed] = useState<boolean>(false);
  const [activeModal, setActiveModal] = useState<ModalType>(null);
  const [erroOperacao, setErroOperacao] = useState<string | null>(null);
  
  // Conferência informada pelo operador no cofre
  const [valorFisicoInformado, setValorFisicoInformado] = useState<string>('');

  // Controle de compensação de adiantamento regimental
  const [aplicarCreditoAdiantamento, setAplicarCreditoAdiantamento] = useState<boolean>(false);

  // Alerta de Bloqueio de Custódia (Zero Pagamento a Descoberto)
  const [bloqueioCustodia, setBloqueioCustodia] = useState<{
    ativo: boolean;
    mensagem: string;
    disponivel: number;
    solicitado: number;
    meio: string;
  } | null>(null);

  // Formulário de Nova Receita (Screenshot Lançar Entrada no Caixa)
  const [newRecCategoriaEntrada, setNewRecCategoriaEntrada] = useState<string>('Outras Entradas');
  const [newRecDestinacaoRecurso, setNewRecDestinacaoRecurso] = useState<string>('Geral / Livre Aplicação');
  const [newRecValor, setNewRecValor] = useState<string>('0,00');
  const [newRecData, setNewRecData] = useState<string>('2026-11-11');
  const [newRecForma, setNewRecForma] = useState<string>('Dinheiro Físico');
  const [newRecMeioFinanceiro, setNewRecMeioFinanceiro] = useState<'CAIXA_FISICO' | 'CONTA_BANCARIA'>('CAIXA_FISICO');
  const [newRecCulto, setNewRecCulto] = useState<string>('Culto da Família (Domingo)');
  const [newRecDestinacaoCategoria, setNewRecDestinacaoCategoria] = useState<string>('Dízimos');
  const [newRecDesc, setNewRecDesc] = useState<string>('');

  // Formulário de Nova Despesa (Screenshot Lançar Saída (Despesa))
  const [newDespDesc, setNewDespDesc] = useState<string>('');
  const [newDespValor, setNewDespValor] = useState<string>('0,00');
  const [newDespData, setNewDespData] = useState<string>('2026-11-11');
  const [newDespFornecedor, setNewDespFornecedor] = useState<string>('');
  const [newDespCategoria, setNewDespCategoria] = useState<string>('Manutenção do Templo');
  const [newDespMeioFinanceiro, setNewDespMeioFinanceiro] = useState<'CAIXA_FISICO' | 'CONTA_BANCARIA' | 'MISTO'>('CAIXA_FISICO');
  const [newDespMistoDinheiro, setNewDespMistoDinheiro] = useState<string>('0,00');
  const [newDespMistoPix, setNewDespMistoPix] = useState<string>('0,00');
  const [newDespForma, setNewDespForma] = useState<string>('Dinheiro Físico');
  const [newDespComprovanteTipo, setNewDespComprovanteTipo] = useState<'FOTO_PDF' | 'ENVELOPE' | 'DEPOIS'>('FOTO_PDF');
  const [newDespComprovanteNome, setNewDespComprovanteNome] = useState<string>('');

  // Formulário de Apuração de Culto / Fechamento de Culto (Screenshot Atualizado)
  const [apuracaoSubtab, setApuracaoSubtab] = useState<'NOVO' | 'HISTORICO'>('NOVO');
  const [apuracaoProposito, setapuracaoProposito] = useState<'GERAR' | 'CONFERIR'>(
    can(currentUser, Permission.APURAR_CULTO_GERAR) ? 'GERAR' : 'CONFERIR'
  );
  const [apuracaoData, setApuracaoData] = useState<string>('2026-11-11');
  const [apuracaoCultoTipo, setApuracaoCultoTipo] = useState<string>('Culto de Celebração (Domingo - Noite)');
  const [apuracaoFisicoDinheiro, setApuracaoFisicoDinheiro] = useState<string>('0,00');
  const [apuracaoBancoPix, setApuracaoBancoPix] = useState<string>('0,00');
  const [apuracaoObs, setApuracaoObs] = useState<string>('');
  const [apuracaoConferenciaResumo, setApuracaoConferenciaResumo] = useState<{
    esperadoFisico: number;
    esperadoBanco: number;
    informadoFisico: number;
    informadoBanco: number;
    difFisico: number;
    difBanco: number;
    culto: string;
    data: string;
  } | null>(null);

  // Formulário de Transferência Interna entre Custódias (Neutra)
  const [suprirDirecao, setSuprirDirecao] = useState<'BANCO_PARA_CAIXA' | 'CAIXA_PARA_BANCO'>('BANCO_PARA_CAIXA');
  const [suprirValor, setSuprirValor] = useState<string>('');
  const [suprirDesc, setSuprirDesc] = useState<string>('');

  // Formulário de Transferência / Repasse Institucional à Sede
  const [transfSedeValor, setTransfSedeValor] = useState<string>('');
  const [transfSedeDesc, setTransfSedeDesc] = useState<string>('');
  const [transfSedeForma, setTransfSedeForma] = useState<string>('PIX (Conta Oficial da Sede)');
  const [transfSedeTipo, setTransfSedeTipo] = useState<'CORRENTE' | 'ADIANTAMENTO'>('CORRENTE');
  const [transfSedeComprovanteTipo, setTransfSedeComprovanteTipo] = useState<'ANEXO_DIGITAL' | 'ENVELOPE_FISICO'>('ANEXO_DIGITAL');
  const [transfSedeComprovanteNome, setTransfSedeComprovanteNome] = useState<string>('');

  const [showDevolverForm, setShowDevolverForm] = useState<boolean>(false);
  const [devolverMotivo, setDevolverMotivo] = useState<string>('');

  const canLancarReceita = can(currentUser, Permission.LANCAR_RECEITA);
  const canLancarDespesa = can(currentUser, Permission.LANCAR_DESPESA);
  const canTransferirCustodia = can(currentUser, Permission.TRANSFERIR_CUSTODIA);
  const canGerirContas = can(currentUser, Permission.GERIR_CONTAS_PAGAR);
  const canGerarCulto = can(currentUser, Permission.APURAR_CULTO_GERAR);
  const canConferirCulto = can(currentUser, Permission.APURAR_CULTO_CONFERIR);
  const canGerirPatrimonio = can(currentUser, Permission.GERIR_PATRIMONIO);
  const canSubmeter = can(currentUser, Permission.SUBMETER_PRESTACAO);

  const targetFilialId = currentUser.filialId === 'SEDE'
    ? (currentFilial?.id || 'SEDE')
    : currentUser.filialId;
  const competenciaFechada = isCompetenciaFechada(selectedMes, targetFilialId, closedMonths, prestacoes);

  const handleSelectMesChange = (novoMes: string) => {
    setSelectedMes(novoMes);
    setErroOperacao(null);
    const dataAlvo = `${novoMes}-11`;
    setDataSelecionada(dataAlvo);
    setNewRecData(`${novoMes}-01`);
    setNewDespData(`${novoMes}-01`);
    setApuracaoData(`${novoMes}-01`);
  };

  // Motor Canônico de Custódia e Repasse
  const posicao = calcularPosicaoFinanceiraSegregada({
    filialId: targetFilialId,
    mesReferencia: selectedMes,
    receitas,
    despesas,
    aberturas,
    prestacoes,
    transferenciasInternas: transferenciasCustodia,
    creditoAdiantamentoSolicitado: aplicarCreditoAdiantamento ? 120 : 0
  });

  // Prestação do mês
  const prestacaoAtual = prestacoes.find(p => p.filialId === targetFilialId && p.mesReferencia === selectedMes);

  // Contagens reais da competência
  const receitasMesFilial = receitas.filter(
    r =>
      !r.cancelado &&
      r.statusContabil !== 'RETIFICADO' &&
      (targetFilialId === 'all' || r.filialId === targetFilialId) &&
      (r.data || '').startsWith(selectedMes)
  );
  const despesasMesFilial = despesas.filter(
    d =>
      !d.cancelado &&
      d.statusContabil !== 'RETIFICADO' &&
      (targetFilialId === 'all' || d.filialId === targetFilialId) &&
      (d.data || '').startsWith(selectedMes)
  );
  const despesasSemComprovanteMes = despesasMesFilial.filter(
    d =>
      !d.comprovanteUrl &&
      !d.comprovantePath &&
      d.comprovanteTipo !== 'ENVELOPE' &&
      d.comprovanteTipo !== 'FISICO_ENVELOPE' &&
      d.comprovanteEstado !== 'FISICO' &&
      d.comprovanteEstado !== 'VALIDADO'
  );
  const envelopesFisicosMesCount = despesasMesFilial.filter(
    d =>
      d.comprovanteTipo === 'ENVELOPE' ||
      d.comprovanteTipo === 'FISICO_ENVELOPE' ||
      d.comprovanteEstado === 'FISICO'
  ).length;

  const sessoesCultoUnidade = sessoesCulto.filter(
    s => targetFilialId === 'all' || s.filialId === targetFilialId
  );

  // Movimentações do dia selecionado (Hoje)
  const receitasHoje = receitas.filter(
    r =>
      !r.cancelado &&
      r.statusContabil !== 'RETIFICADO' &&
      (targetFilialId === 'all' || r.filialId === targetFilialId) &&
      r.data === dataSelecionada
  );
  const despesasHoje = despesas.filter(
    d =>
      !d.cancelado &&
      d.statusContabil !== 'RETIFICADO' &&
      (targetFilialId === 'all' || d.filialId === targetFilialId) &&
      d.data === dataSelecionada
  );
  const despesasHojeSemComprovante = despesasHoje.filter(
    d =>
      !d.comprovanteUrl &&
      !d.comprovantePath &&
      d.comprovanteTipo !== 'ENVELOPE' &&
      d.comprovanteTipo !== 'FISICO_ENVELOPE' &&
      d.comprovanteEstado !== 'FISICO' &&
      d.comprovanteEstado !== 'VALIDADO'
  ).length;

  const totalEntradasHoje = receitasHoje.reduce((acc, r) => acc + r.valor, 0);
  const totalSaidasHoje = despesasHoje.reduce((acc, d) => acc + d.valor, 0);
  const saldoMovimentadoHoje = totalEntradasHoje - totalSaidasHoje;

  // Contas a pagar da congregação
  const contasFilial = contasPagar.filter(c => targetFilialId === 'all' || c.filialId === targetFilialId);
  const contasPendentes = contasFilial.filter(c => c.situacao === 'Pendente');
  const totalContasPendentes = contasPendentes.reduce((acc, c) => acc + c.valor, 0);

  const parseBRL = (txt: string): number => {
    const clean = (txt || '').replace('R$', '').trim().replace(/\./g, '').replace(',', '.');
    const num = parseFloat(clean || '0');
    return Number.isFinite(num) ? round2(num) : 0;
  };

  // Salvar Receita (Lançar Entrada no Caixa)
  const handleSalvarReceita = async (e: React.FormEvent) => {
    e.preventDefault();
    setErroOperacao(null);
    if (!canLancarReceita) {
      setErroOperacao('Acesso negado: lançamento de receitas é exclusivo da Tesouraria da Sede.');
      return;
    }
    const val = parseBRL(newRecValor);
    if (!val || val <= 0) {
      setErroOperacao('Informe um valor maior que zero para lançar a entrada.');
      return;
    }

    try {
      await onAddReceita({
        data: newRecData || dataSelecionada,
        filialId: targetFilialId,
        categoria: newRecDestinacaoCategoria || newRecCategoriaEntrada,
        valor: val,
        formaPagamento: newRecForma,
        meioFinanceiro: newRecMeioFinanceiro,
        descricao: newRecDesc || `${newRecDestinacaoCategoria} — ${newRecCulto} (${newRecDestinacaoRecurso})`,
        cancelado: false
      });

      setNewRecValor('0,00');
      setNewRecDesc('');
      setActiveModal(null);
    } catch (err: any) {
      setErroOperacao(err?.message || 'Operação bloqueada ao salvar entrada.');
    }
  };

  // Salvar Despesa com Trava de Custódia (Lançar Saída)
  const handleSalvarDespesa = async (e: React.FormEvent) => {
    e.preventDefault();
    setErroOperacao(null);
    if (!canLancarDespesa) {
      setErroOperacao('Acesso negado: perfil atual não possui permissão para lançar despesas.');
      return;
    }
    const dataLanc = newDespData || dataSelecionada;
    const mesLanc = dataLanc.slice(0, 7);
    const posLanc =
      mesLanc === selectedMes
        ? posicao
        : calcularPosicaoFinanceiraSegregada({
            filialId: targetFilialId,
            mesReferencia: mesLanc,
            receitas,
            despesas,
            aberturas,
            prestacoes,
            transferenciasInternas: transferenciasCustodia
          });

    if (newDespMeioFinanceiro === 'MISTO') {
      const valDinheiro = parseBRL(newDespMistoDinheiro);
      const valPix = parseBRL(newDespMistoPix);
      const somaMisto = round2(valDinheiro + valPix);
      const valTotal = parseBRL(newDespValor);

      if (valDinheiro <= 0 || valPix <= 0) {
        setErroOperacao('No pagamento Misto, informe valores positivos para Dinheiro Físico e Conta Bancária/PIX.');
        return;
      }
      if (valTotal > 0 && Math.abs(somaMisto - valTotal) > 0.01) {
        setErroOperacao(`A soma do rateio (Dinheiro R$ ${valDinheiro.toFixed(2)} + PIX R$ ${valPix.toFixed(2)} = R$ ${somaMisto.toFixed(2)}) deve coincidir com o Valor Total (R$ ${valTotal.toFixed(2)}).`);
        return;
      }

      const valFis = validarDisponibilidadeCustodia('Dinheiro Físico', valDinheiro, posLanc, 'CAIXA_FISICO');
      if (!valFis.permitido) {
        setBloqueioCustodia({
          ativo: true,
          mensagem: valFis.mensagem,
          disponivel: valFis.saldoDisponivel,
          solicitado: valDinheiro,
          meio: 'Caixa Físico (Dinheiro)'
        });
        return;
      }
      const valBco = validarDisponibilidadeCustodia('PIX', valPix, posLanc, 'CONTA_BANCARIA');
      if (!valBco.permitido) {
        setBloqueioCustodia({
          ativo: true,
          mensagem: valBco.mensagem,
          disponivel: valBco.saldoDisponivel,
          solicitado: valPix,
          meio: 'Conta Bancária (PIX)'
        });
        return;
      }

      try {
        const descBase = newDespDesc || `${newDespCategoria} pago`;
        await onAddDespesa({
          data: dataLanc,
          filialId: targetFilialId,
          categoria: newDespCategoria,
          fornecedor: newDespFornecedor || 'Fornecedor Local',
          descricao: `${descBase} [Parte Dinheiro]`,
          valor: valDinheiro,
          formaPagamento: 'Dinheiro Físico',
          meioFinanceiro: 'CAIXA_FISICO',
          status: 'Efetivado',
          comprovanteTipo: newDespComprovanteTipo,
          comprovanteUrl: newDespComprovanteNome ? `https://storage.local/${newDespComprovanteNome}` : undefined,
          cancelado: false
        });
        await onAddDespesa({
          data: dataLanc,
          filialId: targetFilialId,
          categoria: newDespCategoria,
          fornecedor: newDespFornecedor || 'Fornecedor Local',
          descricao: `${descBase} [Parte PIX/Banco]`,
          valor: valPix,
          formaPagamento: 'PIX',
          meioFinanceiro: 'CONTA_BANCARIA',
          status: 'Efetivado',
          comprovanteTipo: newDespComprovanteTipo,
          comprovanteUrl: newDespComprovanteNome ? `https://storage.local/${newDespComprovanteNome}` : undefined,
          cancelado: false
        });
      } catch (err: any) {
        setErroOperacao(err?.message || 'Erro ao lançar pagamento misto segregado.');
        return;
      }

      setNewDespValor('0,00');
      setNewDespMistoDinheiro('0,00');
      setNewDespMistoPix('0,00');
      setNewDespDesc('');
      setNewDespFornecedor('');
      setNewDespComprovanteNome('');
      setActiveModal(null);
      return;
    }

    const val = parseBRL(newDespValor);
    if (!val || val <= 0) {
      setErroOperacao('Informe um valor válido maior que zero para a saída.');
      return;
    }

    const meioSolicitado = newDespMeioFinanceiro;
    const formaFinal =
      newDespForma !== 'Selecione a forma de pagamento'
        ? newDespForma
        : meioSolicitado === 'CAIXA_FISICO'
          ? 'Dinheiro Físico'
          : 'PIX';

    const validacao = validarDisponibilidadeCustodia(formaFinal, val, posLanc, meioSolicitado);
    if (!validacao.permitido) {
      setBloqueioCustodia({
        ativo: true,
        mensagem: validacao.mensagem,
        disponivel: validacao.saldoDisponivel,
        solicitado: val,
        meio: validacao.meio === 'CAIXA_FISICO' ? 'Caixa Físico (Dinheiro)' : 'Conta Bancária (PIX)'
      });
      return;
    }

    try {
      await onAddDespesa({
        data: dataLanc,
        filialId: targetFilialId,
        categoria: newDespCategoria,
        fornecedor: newDespFornecedor || 'Fornecedor Local',
        descricao: newDespDesc || `${newDespCategoria} pago`,
        valor: val,
        formaPagamento: formaFinal,
        meioFinanceiro: meioSolicitado,
        status: 'Efetivado',
        comprovanteTipo: newDespComprovanteTipo,
        comprovanteUrl: newDespComprovanteNome ? `https://storage.local/${newDespComprovanteNome}` : undefined,
        cancelado: false
      });

      setNewDespValor('0,00');
      setNewDespDesc('');
      setNewDespFornecedor('');
      setNewDespComprovanteNome('');
      setActiveModal(null);
    } catch (err: any) {
      setErroOperacao(err?.message || 'Operação bloqueada ao lançar despesa.');
    }
  };

  // Salvar Apuração de Culto (Fechamento de Culto com Modo Conferência e Anti-Duplicidade)
  const handleSalvarApuracao = async (e: React.FormEvent) => {
    e.preventDefault();
    setErroOperacao(null);
    if (!canGerarCulto && !canConferirCulto) {
      setErroOperacao('Acesso negado: perfil atual não possui permissão para apuração de culto.');
      return;
    }
    const propositoEfetivo = canGerarCulto ? apuracaoProposito : 'CONFERIR';
    if (apuracaoProposito === 'GERAR' && !canGerarCulto) {
      setErroOperacao('Acesso negado: o modo "Registrar e Gerar Receitas" é exclusivo da Tesouraria da Sede.');
      return;
    }
    const valFisico = parseBRL(apuracaoFisicoDinheiro);
    const valBanco = parseBRL(apuracaoBancoPix);
    const dataCulto = apuracaoData || dataSelecionada;

    if (valFisico <= 0 && valBanco <= 0) {
      setErroOperacao('Informe pelo menos um valor positivo em Dinheiro ou PIX para concluir o fechamento.');
      return;
    }

    const chaveUnica = `${targetFilialId}::${dataCulto}::${apuracaoCultoTipo}`;

    try {
      if (propositoEfetivo === 'CONFERIR') {
        const receitasData = receitas.filter(
          r =>
            !r.cancelado &&
            r.statusContabil !== 'RETIFICADO' &&
            r.filialId === targetFilialId &&
            r.data === dataCulto
        );
        const esperadoFisico = round2(
          receitasData
            .filter(r => r.meioFinanceiro === 'CAIXA_FISICO')
            .reduce((acc, r) => acc + r.valor, 0)
        );
        const esperadoBanco = round2(
          receitasData
            .filter(r => r.meioFinanceiro === 'CONTA_BANCARIA')
            .reduce((acc, r) => acc + r.valor, 0)
        );
        const difFisico = round2(valFisico - esperadoFisico);
        const difBanco = round2(valBanco - esperadoBanco);
        const divergenciaTotal = round2(Math.abs(difFisico) + Math.abs(difBanco));

        if (onAddSessaoCulto) {
          await onAddSessaoCulto({
            filialId: targetFilialId,
            data: dataCulto,
            culto: apuracaoCultoTipo,
            proposito: 'CONFERIR',
            valorFisico: valFisico,
            valorBanco: valBanco,
            chaveUnica,
            observacao: apuracaoObs || 'Conferência espelho de lançamentos individuais',
            divergenciaDetectada: divergenciaTotal
          });
        }

        setApuracaoConferenciaResumo({
          esperadoFisico,
          esperadoBanco,
          informadoFisico: valFisico,
          informadoBanco: valBanco,
          difFisico,
          difBanco,
          culto: apuracaoCultoTipo,
          data: dataCulto
        });
        return;
      }

      // Modo GERAR: proteção contra duplicidade
      if (sessoesCulto.some(s => s.proposito === 'GERAR' && s.chaveUnica === chaveUnica)) {
        setErroOperacao(
          `Duplicidade bloqueada: já existe sessão GERADA para "${apuracaoCultoTipo}" em ${dataCulto}. Use "Apenas Conferir Lançamentos" ou retifique o lançamento original.`
        );
        return;
      }

      if (onAddSessaoCulto) {
        await onAddSessaoCulto({
          filialId: targetFilialId,
          data: dataCulto,
          culto: apuracaoCultoTipo,
          proposito: 'GERAR',
          valorFisico: valFisico,
          valorBanco: valBanco,
          chaveUnica,
          observacao: apuracaoObs || 'Fechamento de Culto',
          divergenciaDetectada: 0
        });
      }

      if (valFisico > 0) {
        await onAddReceita({
          data: dataCulto,
          filialId: targetFilialId,
          categoria: 'Arrecadação de Culto',
          valor: valFisico,
          formaPagamento: 'Dinheiro Físico',
          meioFinanceiro: 'CAIXA_FISICO',
          sessaoCultoKey: chaveUnica,
          descricao: `Arrecadação Espécie (${apuracaoCultoTipo}) — ${apuracaoObs || 'Fechamento de Culto'}`,
          cancelado: false
        });
      }

      if (valBanco > 0) {
        await onAddReceita({
          data: dataCulto,
          filialId: targetFilialId,
          categoria: 'Arrecadação de Culto',
          valor: valBanco,
          formaPagamento: 'PIX',
          meioFinanceiro: 'CONTA_BANCARIA',
          sessaoCultoKey: chaveUnica,
          descricao: `Arrecadação PIX/Bancário (${apuracaoCultoTipo}) — ${apuracaoObs || 'Fechamento de Culto'}`,
          cancelado: false
        });
      }

      setApuracaoConferenciaResumo(null);
      setApuracaoFisicoDinheiro('0,00');
      setApuracaoBancoPix('0,00');
      setApuracaoObs('');
      setActiveModal(null);
    } catch (err: any) {
      setErroOperacao(err?.message || 'Erro ao concluir fechamento de culto.');
    }
  };

  // Salvar Transferência Interna Neutra entre Custódias (Depositar / Suprir Caixa)
  const handleSalvarSuprimento = async (e: React.FormEvent) => {
    e.preventDefault();
    setErroOperacao(null);
    if (!canTransferirCustodia) {
      setErroOperacao('Acesso negado: transferência entre custódias não permitida para este perfil.');
      return;
    }
    const val = parseBRL(suprirValor);
    if (!val || val <= 0) {
      setErroOperacao('Informe um valor maior que zero para transferência entre custódias.');
      return;
    }

    const origem = suprirDirecao === 'BANCO_PARA_CAIXA' ? 'CONTA_BANCARIA' : 'CAIXA_FISICO';
    const destino = suprirDirecao === 'BANCO_PARA_CAIXA' ? 'CAIXA_FISICO' : 'CONTA_BANCARIA';

    const validacao = validarTransferenciaCustodia({
      origem,
      destino,
      valor: val,
      posicao
    });
    if (!validacao.permitido) {
      setBloqueioCustodia({
        ativo: true,
        mensagem: validacao.mensagem,
        disponivel: validacao.saldoDisponivel,
        solicitado: val,
        meio: origem === 'CAIXA_FISICO' ? 'Caixa Físico (Dinheiro)' : 'Conta Bancária (PIX)'
      });
      return;
    }

    try {
      if (onAddTransferenciaCustodia) {
        await onAddTransferenciaCustodia({
          data: dataSelecionada,
          filialId: targetFilialId,
          origem,
          destino,
          valor: val,
          descricao:
            suprirDesc ||
            (origem === 'CONTA_BANCARIA'
              ? 'Saque / Suprimento do Banco para Caixa Físico'
              : 'Depósito do Caixa Físico para Conta Bancária')
        });
      }
      setSuprirValor('');
      setSuprirDesc('');
      setActiveModal(null);
    } catch (err: any) {
      setErroOperacao(err?.message || 'Não foi possível concluir a transferência entre custódias.');
    }
  };

  // Salvar Transferência / Repasse à Sede
  const handleSalvarTransferenciaSede = async (e: React.FormEvent) => {
    e.preventDefault();
    setErroOperacao(null);
    if (!canLancarDespesa) {
      setErroOperacao('Acesso negado: registro de repasse financeiro não permitido para este perfil.');
      return;
    }
    const val = parseBRL(transfSedeValor);
    if (!val || val <= 0) return;

    const isDinheiro = transfSedeForma.toLowerCase().includes('dinheiro');
    const meioFinanceiro = isDinheiro ? 'CAIXA_FISICO' : 'CONTA_BANCARIA';
    const validacao = validarDisponibilidadeCustodia(isDinheiro ? 'Dinheiro' : 'PIX', val, posicao, meioFinanceiro);
    if (!validacao.permitido) {
      setBloqueioCustodia({
        ativo: true,
        mensagem: validacao.mensagem,
        disponivel: validacao.saldoDisponivel,
        solicitado: val,
        meio: validacao.meio === 'CAIXA_FISICO' ? 'Caixa Físico (Dinheiro)' : 'Conta Bancária (PIX)'
      });
      return;
    }

    const tipoLabel = transfSedeTipo === 'ADIANTAMENTO'
      ? 'Adiantamento Regimental (Crédito)'
      : `Repasse Corrente (${selectedMes})`;

    try {
      await onAddDespesa({
        data: dataSelecionada,
        filialId: targetFilialId,
        categoria: 'Repasse Institucional à Sede',
        tipoRepasse: transfSedeTipo,
        descricao: transfSedeDesc || `${tipoLabel} — ${transfSedeForma}`,
        valor: val,
        formaPagamento: transfSedeForma,
        meioFinanceiro,
        status: 'Efetivado',
        comprovanteTipo: transfSedeComprovanteTipo === 'ANEXO_DIGITAL' ? 'FOTO_PDF' : 'ENVELOPE',
        comprovanteNome: transfSedeComprovanteNome || undefined,
        comprovanteUrl: transfSedeComprovanteNome ? `https://storage.local/${transfSedeComprovanteNome}` : undefined,
        cancelado: false
      });

      setTransfSedeValor('');
      setTransfSedeDesc('');
      setTransfSedeComprovanteNome('');
      setActiveModal(null);
    } catch (err: any) {
      setErroOperacao(err?.message || 'Operação bloqueada ao registrar repasse à Sede.');
    }
  };

  return (
    <div className="space-y-6 max-w-full antialiased">
      {/* ALERTAS GERAIS DE COMPETÊNCIA FECHADA OU BLOQUEIO OPERACIONAL */}
      {competenciaFechada && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-2xl p-4 flex items-center gap-3 text-xs text-amber-900 dark:text-amber-200">
          <Lock className="h-4 w-4 text-amber-600 shrink-0" />
          <span>
            <strong>Competência {selectedMes} selada/homologada pela Sede.</strong> Novos lançamentos, transferências ou alterações estão bloqueados nesta competência.
          </span>
        </div>
      )}

      {posicao.bloqueioAbertura && (
        <div className="bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 rounded-2xl p-4 flex items-start gap-3 text-xs text-rose-800 dark:text-rose-200">
          <ShieldAlert className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <strong className="block font-black">
              Bloqueio de Custódia (Fail-Closed): Certificado de Abertura Ausente ou Não Homologado
            </strong>
            <span>
              Motivo: <code>{posicao.motivoBloqueio || 'CERTIFICADO_AUSENTE'}</code> ({posicao.origemSaldoInicial}). Despesas, transferências entre custódias, submissão, homologação e transporte M→M+1 permanecem bloqueados até certificação formal pela Sede.
            </span>
          </div>
        </div>
      )}

      {erroOperacao && (
        <div className="bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 rounded-2xl p-4 flex items-start justify-between gap-3 text-xs text-rose-800 dark:text-rose-200">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <strong className="block font-black">Operação Não Efetivada</strong>
              <span>{erroOperacao}</span>
            </div>
          </div>
          <button onClick={() => setErroOperacao(null)} className="text-rose-500 hover:text-rose-700 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 1. CARD SUPERIOR DE BOAS-VINDAS & SELETOR DE COMPETÊNCIA */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 md:p-8 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-[11px] font-bold border border-blue-200/60 dark:border-blue-900 mb-2">
            <Sparkles className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            <span>PAINEL OPERACIONAL DA TESOURARIA • {currentFilial?.name || 'AD Brás Paraíba'}</span>
          </div>

          <h1 className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            Tesouraria Fácil
          </h1>

          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
            Olá, <strong>{currentUser.name}</strong>. Aqui está o resumo das atividades operacionais da sua congregação.
          </p>
        </div>

        {/* Seletor de Competência Oficial */}
        <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3.5 py-2 rounded-2xl self-stretch md:self-auto justify-between cursor-pointer">
          <Calendar className="h-4 w-4 text-slate-500" />
          <select
            value={selectedMes}
            onChange={(e) => handleSelectMesChange(e.target.value)}
            className="bg-transparent text-xs font-black text-slate-800 dark:text-white focus:outline-none cursor-pointer pr-2"
          >
            <option value="2026-12">dezembro de 2026 (Próxima Competência)</option>
            <option value="2026-11">novembro de 2026 ⭐ (Ciclo Ativo)</option>
            <option value="2026-10">outubro de 2026 (Histórico Selado)</option>
            <option value="2026-09">setembro de 2026 (Histórico)</option>
          </select>
          <Calendar className="h-4 w-4 text-slate-400" />
        </div>
      </div>

      {/* 2. CARD CENTRAL DARK: MINHA CENTRAL DE PENDÊNCIAS */}
      <div className="rounded-3xl p-6 md:p-8 bg-[#101828] text-white border border-slate-800 shadow-xl space-y-6">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
            <Check className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-black text-white">Minha Central de Pendências</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Parabéns! Sua congregação está com todas as tarefas e comprovantes em dia.
            </p>
          </div>
        </div>

        {/* 4 Caixas de Indicadores Operacionais */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Caixa 1: Próximos Pagamentos */}
          <div className="bg-white/5 border border-white/10 rounded-2xl p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-400 mb-1">
              <span className="text-[10px] font-black uppercase tracking-wider">Próximos Pagamentos</span>
              <Clock className="h-4 w-4 text-slate-400" />
            </div>
            <div className="text-xl font-black text-white mt-1">
              {contasPendentes.length} agendada(s)
            </div>
            <span className="text-[11px] text-slate-400 mt-0.5 block">
              Nenhuma conta atrasada
            </span>
            <button
              onClick={() => setActiveModal('CONTAS_PAGAR')}
              className="text-xs font-bold text-blue-400 hover:text-blue-300 mt-3 flex items-center gap-1 cursor-pointer text-left"
            >
              Ver contas <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Caixa 2: Comprovantes */}
          <div className="bg-white/5 border border-white/10 rounded-2xl p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-400 mb-1">
              <span className="text-[10px] font-black uppercase tracking-wider">Comprovantes</span>
              <Paperclip className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="text-xl font-black text-white mt-1">
              {despesasSemComprovanteMes.length === 0
                ? '100% Regularizado'
                : `${despesasSemComprovanteMes.length} pendente(s)`}
            </div>
            <span className="text-[11px] text-slate-400 mt-0.5 block">
              {despesasSemComprovanteMes.length === 0
                ? 'Todos anexados ou em envelope'
                : 'Despesas aguardando anexo fiscal'}
            </span>
            <button
              onClick={() => setActiveModal('COMPROVANTES')}
              className="text-xs font-bold text-amber-400 hover:text-amber-300 mt-3 flex items-center gap-1 cursor-pointer text-left"
            >
              Ver relação <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Caixa 3: Envelopes Físicos */}
          <div className="bg-white/5 border border-white/10 rounded-2xl p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-400 mb-1">
              <span className="text-[10px] font-black uppercase tracking-wider">Envelopes Físicos</span>
              <FileText className="h-4 w-4 text-amber-400" />
            </div>
            <div className="text-xl font-black text-white mt-1">
              {envelopesFisicosMesCount} documento(s)
            </div>
            <span className="text-[11px] text-slate-400 mt-0.5 block">
              Entregar na Sede no malote mensal
            </span>
            <button
              onClick={() => setActiveModal('ENVELOPES')}
              className="text-xs font-bold text-indigo-400 hover:text-indigo-300 mt-3 flex items-center gap-1 cursor-pointer text-left"
            >
              Ver lista <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Caixa 4: Prestação da Competência */}
          <div className="bg-white/5 border border-white/10 rounded-2xl p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-400 mb-1">
              <span className="text-[10px] font-black uppercase tracking-wider">Prestação {selectedMes}</span>
              <BarChart3 className="h-4 w-4 text-blue-400" />
            </div>
            <div className="text-lg font-black text-white mt-1">
              {prestacaoAtual?.situacao || (competenciaFechada ? 'Homologada pela Sede' : 'Em Elaboração')}
            </div>
            <span className="text-[11px] text-slate-400 mt-0.5 block">
              {prestacaoAtual?.status === 'Aprovado' || prestacaoAtual?.status === 'Homologada' || competenciaFechada
                ? 'Aprovada e Homologada'
                : (prestacaoAtual ? 'Aguardando Visto / Análise' : 'Aguardando fechamento')}
            </span>
            <button
              onClick={() => setActiveModal('PRESTACAO')}
              className="text-xs font-bold text-emerald-400 hover:text-emerald-300 mt-3 flex items-center gap-1 cursor-pointer text-left"
            >
              Ver detalhes <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Alerta Preditivo Operacional */}
        <div className="bg-[#1e293b]/90 border border-slate-700/80 rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-400" />
              <span className="text-xs font-black uppercase tracking-wider text-blue-300">
                Alerta Preditivo Operacional
              </span>
              <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-900 text-[10px] font-extrabold uppercase">
                Apoio à Decisão
              </span>
            </div>
            <span className="text-[11px] text-slate-400">
              Histórico &lt; 3 meses • Motor Estatístico
            </span>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">
            Dados insuficientes para gerar uma projeção confiável. Continue registrando as receitas e despesas mensais para habilitar a inteligência preditiva com segurança.
          </p>

          <div className="bg-[#0f172a] border border-slate-700/80 rounded-xl p-3 flex items-center gap-2 text-xs text-slate-300">
            <Info className="h-4 w-4 text-blue-400 shrink-0" />
            <span>
              <strong>Recomendação prática:</strong> Mantenha os lançamentos do mês atualizados e anexe os comprovantes das despesas.
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-400">
            <span>
              🛡️ IA — APOIO À DECISÃO • Estimativa baseada no ERP • Sem autoridade contábil
            </span>
            {canAccessTab(currentUser, 'projecao-ia') && (
              <button
                onClick={() => onNavigateTab('projecao-ia')}
                className="text-blue-400 hover:text-blue-300 font-bold hover:underline cursor-pointer"
              >
                Ver Análise Completa
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 3. TRÊS GRANDES CARDS DE AÇÃO */}
      {!canLancarReceita && !canLancarDespesa && !canGerarCulto && !canConferirCulto ? (
        <div className="bg-slate-50 dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
          <Shield className="h-5 w-5 text-indigo-600 shrink-0" />
          <span>
            <strong>Modo Somente Inspeção / Governança:</strong> este perfil não executa lançamentos operacionais de caixa, entradas ou despesas. Utilize os painéis abaixo para conferência e acompanhamento.
          </span>
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Recebi Dinheiro */}
        {canLancarReceita && (
        <div 
          onClick={() => setActiveModal('RECEBER')}
          className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm hover:shadow-md transition flex items-center justify-between cursor-pointer group"
        >
          <div className="flex items-center gap-3.5">
            <div className="h-12 w-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-black text-xl shrink-0 group-hover:scale-105 transition">
              $
            </div>
            <div>
              <span className="text-[10px] font-black uppercase text-emerald-600 dark:text-emerald-400 tracking-wider block">
                Entradas
              </span>
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                Recebi Dinheiro
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Dízimos, ofertas, PIX e campanhas
              </p>
            </div>
          </div>

          <div className="h-9 w-9 rounded-full bg-slate-100 dark:bg-slate-800 group-hover:bg-emerald-600 group-hover:text-white text-slate-600 dark:text-slate-300 flex items-center justify-center font-black text-lg transition shrink-0">
            +
          </div>
        </div>
        )}

        {/* Paguei Alguma Coisa */}
        {canLancarDespesa && (
        <div 
          onClick={() => setActiveModal('PAGAR')}
          className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm hover:shadow-md transition flex items-center justify-between cursor-pointer group"
        >
          <div className="flex items-center gap-3.5">
            <div className="h-12 w-12 rounded-2xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition">
              <Receipt className="h-6 w-6" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase text-rose-600 dark:text-rose-400 tracking-wider block">
                Saídas
              </span>
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                Paguei Alguma Coisa
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[190px]">
                Registrar pagamento realizado pela cong...
              </p>
            </div>
          </div>

          <div className="h-9 w-9 rounded-full bg-slate-100 dark:bg-slate-800 group-hover:bg-rose-600 group-hover:text-white text-slate-600 dark:text-slate-300 flex items-center justify-center font-black text-lg transition shrink-0">
            +
          </div>
        </div>
        )}

        {/* Apurar Culto / Envelopes */}
        {(canGerarCulto || canConferirCulto) && (
        <div 
          onClick={() => {
            if (!canGerarCulto) setapuracaoProposito('CONFERIR');
            setActiveModal('APURAR_CULTO');
          }}
          className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm hover:shadow-md transition flex items-center justify-between cursor-pointer group"
        >
          <div className="flex items-center gap-3.5">
            <div className="h-12 w-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition">
              <Church className="h-6 w-6" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase text-blue-600 dark:text-blue-400 tracking-wider block">
                Arrecadação
              </span>
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                Apurar Culto / Envelopes
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[190px]">
                {canGerarCulto
                  ? 'Lançar contagem de dízimos, ofertas e vi...'
                  : 'Conferência espelho de lançamentos do culto'}
              </p>
            </div>
          </div>

          <div className="h-9 w-9 rounded-full bg-slate-100 dark:bg-slate-800 group-hover:bg-blue-600 group-hover:text-white text-slate-600 dark:text-slate-300 flex items-center justify-center transition shrink-0">
            <CheckCheck className="h-4 w-4" />
          </div>
        </div>
        )}
      </div>
      )}

      {/* 4. CHECKLIST DE FECHAMENTO DIÁRIO (SCREENSHOT 1) */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200/60">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">
                  Checklist de Fechamento Diário
                </h3>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-extrabold text-[10px] uppercase flex items-center gap-1.5 border border-emerald-200">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Fechamento em Dia
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Conferência operacional diária da congregação (Culto, Comprovantes e Caixa Físico)
              </p>
            </div>
          </div>

          {/* Seletor de Data e Botão Recolher */}
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300">
              <Calendar className="h-3.5 w-3.5 text-slate-500" />
              <input
                type="date"
                value={dataSelecionada}
                onChange={(e) => setDataSelecionada(e.target.value)}
                className="bg-transparent focus:outline-none cursor-pointer"
              />
            </div>
            <button
              onClick={() => setIsChecklistCollapsed(!isChecklistCollapsed)}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              title="Expandir/Recolher Checklist"
            >
              {isChecklistCollapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {!isChecklistCollapsed && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            {/* Bloco 1: Registro do Culto do Dia */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-850 border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-extrabold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Church className="h-4 w-4 text-blue-600" />
                    1. Registro do Culto do Dia
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-[10px]">
                    {receitasHoje.length} apurado(s)
                  </span>
                </div>
                <p className="text-slate-500 dark:text-slate-400 text-xs mt-2">
                  {receitasHoje.length > 0 
                    ? `${receitasHoje.length} recebimento(s) no valor de R$ ${totalEntradasHoje.toFixed(2)}.`
                    : 'Nenhum culto com arrecadação registrado na data selecionada.'}
                </p>
              </div>
              <div className="flex items-center justify-between pt-4 text-[11px]">
                <span className="text-slate-400 font-medium">Termo de contagem diária</span>
                {(canGerarCulto || canConferirCulto) && (
                  <button
                    onClick={() => {
                      if (!canGerarCulto) setapuracaoProposito('CONFERIR');
                      setActiveModal('APURAR_CULTO');
                    }}
                    className="font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1 cursor-pointer"
                  >
                    Conferir Culto <ArrowRight className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>

            {/* Bloco 2: Auditoria de Recibos */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-850 border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-extrabold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Receipt className="h-4 w-4 text-rose-600" />
                    2. Auditoria de Recibos
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-[10px]">
                    {despesasHojeSemComprovante === 0 ? '100% OK' : `${despesasHojeSemComprovante} pendente(s)`}
                  </span>
                </div>
                <p className="text-slate-500 dark:text-slate-400 text-xs mt-2">
                  {despesasHoje.length > 0
                    ? `${despesasHoje.length} saída(s) totalizando R$ ${totalSaidasHoje.toFixed(2)}.`
                    : 'Nenhuma despesa ou saída registrada na data selecionada.'}
                </p>
              </div>
              <div className="flex items-center justify-between pt-4 text-[11px]">
                <span className="text-slate-400 font-medium">Auditoria diária de notas</span>
                {canAccessTab(currentUser, 'despesas') && (
                  <button
                    onClick={() => onNavigateTab('despesas')}
                    className="font-bold text-rose-600 hover:text-rose-700 flex items-center gap-1 cursor-pointer"
                  >
                    Ver Despesas <ArrowRight className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>

            {/* Bloco 3: Caixa Físico (Cofre) */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-850 border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-extrabold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Coins className="h-4 w-4 text-emerald-600" />
                    3. Caixa Físico (Cofre)
                  </span>
                  <span className="font-black text-emerald-600 text-xs">
                    ERP: R$ {posicao.saldoAtualFisico.toFixed(2)}
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <span className="text-[11px] text-slate-500 shrink-0">Valor Físico Contado:</span>
                  <input
                    type="text"
                    placeholder="R$ Informe a contagem"
                    value={valorFisicoInformado}
                    onChange={(e) => setValorFisicoInformado(e.target.value)}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs font-bold text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <p className="text-[10px] text-slate-400 mt-3">
                * Conferência informada pelo operador. Não altera saldos automaticamente.
              </p>
            </div>
          </div>
        )}

        <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5">
            <Shield className="h-3.5 w-3.5 text-blue-500" />
            Painel Assistencial: Garante a conformidade das entradas e saídas antes do fechamento mensal oficial.
          </span>
          <span className="font-black uppercase tracking-wider text-slate-500">
            SSOT Auditável
          </span>
        </div>
      </div>

      {/* 5. MOVIMENTAÇÕES DO DIA (HOJE) (SCREENSHOT 2) */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
              <Clock className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">
                  Movimentações do Dia (Hoje)
                </h3>
                <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 text-[10px] font-black">
                  {dataSelecionada.split('-').reverse().join('/')}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Confirmação imediata de todas as entradas e despesas lançadas nesta data
              </p>
            </div>
          </div>

          {canAccessTab(currentUser, 'receitas') && (
            <button
              onClick={() => onNavigateTab('receitas')}
              className="text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-blue-600 flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5" />
              Ver Extrato Completo
            </button>
          )}
        </div>

        {/* 3 Indicadores Rápidos */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="p-4 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/60 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-400 block">
                Entradas Hoje ({receitasHoje.length})
              </span>
              <span className="text-lg font-black text-emerald-800 dark:text-emerald-200">
                R$ {totalEntradasHoje.toFixed(2)}
              </span>
            </div>
            <ArrowDownRight className="h-5 w-5 text-emerald-600" />
          </div>

          <div className="p-4 rounded-2xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200/60 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-black uppercase text-rose-700 dark:text-rose-400 block">
                Saídas Hoje ({despesasHoje.length})
              </span>
              <span className="text-lg font-black text-rose-800 dark:text-rose-200">
                R$ {totalSaidasHoje.toFixed(2)}
              </span>
            </div>
            <ArrowUpRight className="h-5 w-5 text-rose-600" />
          </div>

          <div className="p-4 rounded-2xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/60 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-black uppercase text-blue-700 dark:text-blue-400 block">
                Saldo Movimentado
              </span>
              <span className="text-lg font-black text-blue-900 dark:text-blue-200">
                R$ {saldoMovimentadoHoje.toFixed(2)}
              </span>
            </div>
            <Wallet className="h-5 w-5 text-blue-600" />
          </div>
        </div>

        {/* Mensagem de estado vazio ou lista de lançamentos */}
        {receitasHoje.length === 0 && despesasHoje.length === 0 ? (
          <div className="p-8 text-center space-y-1.5 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
            <Clock className="h-6 w-6 text-slate-300 dark:text-slate-600 mx-auto" />
            <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Nenhum lançamento registrado hoje até o momento.
            </h4>
            <p className="text-[11px] text-slate-400 max-w-md mx-auto">
              Ao registrar uma entrada, apurar culto ou lançar uma despesa com data de hoje, ela aparecerá aqui instantaneamente para sua conferência.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {[...receitasHoje, ...despesasHoje].map(item => (
              <div key={item.id} className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl flex items-center justify-between text-xs">
                <div>
                  <span className="font-bold text-slate-900 dark:text-white block">{item.descricao}</span>
                  <span className="text-[10px] text-slate-400">{item.categoria} • {item.formaPagamento}</span>
                </div>
                <span className={`font-black ${'valor' in item && 'status' in item ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {'status' in item ? '− ' : '+ '}R$ {item.valor.toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 6. DUAS COLUNAS PRINCIPAIS: MINHA POSIÇÃO FINANCEIRA (ESQ) & CONTAS A VENCER (DIR) (SCREENSHOTS 2 & 3) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* COLUNA ESQUERDA: MINHA POSIÇÃO FINANCEIRA & REPASSE (LARGURA 7/12) */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 md:p-8 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-6">
            
            {/* Header da Posição */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200/60">
                  <Wallet className="h-6 w-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-black text-slate-900 dark:text-white uppercase tracking-wider">
                      Minha Posição Financeira
                    </h3>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-[10px]">
                      {selectedMes}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-extrabold text-[10px] uppercase">
                      Segregação SSOT
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Balanço operacional segregado em tempo real
                  </p>
                </div>
              </div>
            </div>

            {/* Dois Botões de Ação de Transferência */}
            {(canTransferirCustodia || canLancarDespesa) && (
            <div className="grid grid-cols-2 gap-3">
              {canTransferirCustodia && (
                <button
                  onClick={() => setActiveModal('SUPRIR_CAIXA')}
                  className="py-2.5 px-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition"
                >
                  <ArrowLeftRight className="h-4 w-4" />
                  <span>Depositar / Suprir Caixa</span>
                </button>
              )}

              {canLancarDespesa && (
                <button
                  onClick={() => setActiveModal('TRANSFERENCIA_SEDE')}
                  className="py-2.5 px-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-900 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition"
                >
                  <Landmark className="h-4 w-4" />
                  <span>Transferência à Sede</span>
                </button>
              )}
            </div>
            )}

            {/* 2 Caixas de Custódia Segregada */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Caixa Físico (Espécie) */}
              <div className="p-5 rounded-2xl bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/40 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="h-6 w-6 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-black text-xs">$</span>
                    <span className="font-extrabold text-xs text-slate-900 dark:text-white uppercase">
                      Caixa Físico (Espécie)
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                    Cofre Local
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs pt-1">
                  <div>
                    <span className="text-[10px] text-slate-500 block">Entradas:</span>
                    <span className="font-extrabold text-emerald-600">R$ {posicao.entradasFisico.toFixed(2)}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-slate-500 block">Saídas:</span>
                    <span className="font-extrabold text-rose-600">R$ {posicao.saidasFisico.toFixed(2)}</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-emerald-200/50 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Saldo no Cofre:</span>
                  <span className="text-xl font-black text-emerald-600">
                    R$ {posicao.saldoAtualFisico.toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Banco / PIX */}
              <div className="p-5 rounded-2xl bg-blue-50/40 dark:bg-blue-950/20 border border-blue-200/70 dark:border-blue-900/40 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Landmark className="h-4 w-4 text-blue-600" />
                    <span className="font-extrabold text-xs text-slate-900 dark:text-white uppercase">
                      Banco / PIX
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 text-[10px] font-bold">
                    Banco Local
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs pt-1">
                  <div>
                    <span className="text-[10px] text-slate-500 block">Entradas:</span>
                    <span className="font-extrabold text-blue-600">R$ {posicao.entradasBanco.toFixed(2)}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-slate-500 block">Saídas:</span>
                    <span className="font-extrabold text-rose-600">R$ {posicao.saidasBanco.toFixed(2)}</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-blue-200/50 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Saldo Bancário:</span>
                  <span className={`text-xl font-black ${posicao.saldoAtualBanco >= 0 ? 'text-blue-600' : 'text-rose-600'}`}>
                    R$ {posicao.saldoAtualBanco.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>

            {/* Saldo Total Consolidado da Congregação (Screenshot 4) */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-850 border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-xs font-black uppercase text-slate-800 dark:text-slate-200 block">
                  SALDO TOTAL CONSOLIDADO DA CONGREGAÇÃO
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Caixa Físico (R$ {posicao.saldoAtualFisico.toFixed(2)}) + Bancário ({posicao.saldoAtualBanco < 0 ? `-R$ ${Math.abs(posicao.saldoAtualBanco).toFixed(2)}` : `R$ ${posicao.saldoAtualBanco.toFixed(2)}`})
                </span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-slate-400 block font-bold uppercase">Saldo Disponível:</span>
                <span className="text-2xl font-black text-emerald-600">
                  R$ {posicao.saldoTotalDisponivel.toFixed(2)}
                </span>
              </div>
            </div>

            {/* Grid com 4 Indicadores Detalhados (Screenshot 4) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-850 border border-slate-200/60 dark:border-slate-800">
                <span className="text-[9px] font-bold text-slate-400 uppercase block">SALDO INICIAL TRANSPORTADO</span>
                <span className="text-sm font-black text-slate-900 dark:text-white block mt-0.5">
                  R$ {posicao.saldoInicialTotal.toFixed(2)}
                </span>
                <span className="text-[9px] text-slate-400 block mt-0.5">
                  Origem: {posicao.origemSaldoInicial || 'Abertura'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-850 border border-slate-200/60 dark:border-slate-800">
                <span className="text-[9px] font-bold text-slate-400 uppercase block">ENTRADAS DA COMPETÊNCIA</span>
                <span className="text-sm font-black text-emerald-600 block mt-0.5">
                  R$ {posicao.totalEntradasAtivas.toFixed(2)}
                </span>
                <span className="text-[9px] text-slate-400 block mt-0.5">
                  {receitasMesFilial.length} lançamento(s){competenciaFechada ? ' • homologado' : ''}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-850 border border-slate-200/60 dark:border-slate-800">
                <span className="text-[9px] font-bold text-slate-400 uppercase block">DESPESAS EFETIVADAS DA COMPETÊNCIA</span>
                <span className="text-sm font-black text-rose-600 block mt-0.5">
                  R$ {posicao.totalSaidas.toFixed(2)}
                </span>
                <span className="text-[9px] text-slate-400 block mt-0.5">
                  {despesasMesFilial.length} efetivada(s){competenciaFechada ? ' • homologado' : ''}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-850 border border-slate-200/60 dark:border-slate-800">
                <span className="text-[9px] font-bold text-slate-400 uppercase block">FLUXO FINANCEIRO LÍQUIDO</span>
                <span className="text-sm font-black text-slate-900 dark:text-white block mt-0.5">
                  R$ {(posicao.totalEntradasAtivas - posicao.totalSaidas).toFixed(2)}
                </span>
                <span className="text-[9px] text-slate-400 block mt-0.5">Entradas - Saídas</span>
              </div>
            </div>

            {/* Repasse Oficial do Mês (30%) (Screenshot 4) */}
            <div
              onClick={() => canLancarDespesa && setActiveModal('TRANSFERENCIA_SEDE')}
              className={`p-5 rounded-2xl bg-indigo-50/40 dark:bg-indigo-950/20 border border-indigo-200/70 dark:border-indigo-900/40 transition space-y-4 ${
                canLancarDespesa ? 'hover:border-indigo-300 dark:hover:border-indigo-700 cursor-pointer' : ''
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ArrowUpRight className="h-4 w-4 text-indigo-600" />
                  <span className="text-xs font-black uppercase text-indigo-950 dark:text-indigo-200 tracking-wider">
                    Repasse Oficial do Mês (30%)
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-extrabold text-[10px] uppercase border border-slate-300 dark:border-slate-700">
                  {posicao.repasseQuitado || posicao.repasseLiquidoAPagar === 0 ? '✓ Quitado' : 'A Repassar'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block text-[11px]">Repasse devido (30%):</span>
                  <span className="font-extrabold text-slate-900 dark:text-white">R$ {posicao.repasseDevidoBruto.toFixed(2)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Transf. emergenciais:</span>
                  <span className="font-extrabold text-slate-900 dark:text-white">R$ 0,00</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Repasse já compensado:</span>
                  <span className="font-extrabold text-emerald-600">R$ {(posicao.repasseJaCompensado ?? posicao.creditoAplicado).toFixed(2)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Saldo a repassar:</span>
                  <span className="font-extrabold text-emerald-600">R$ {posicao.repasseLiquidoAPagar.toFixed(2)}</span>
                </div>
              </div>

              <div className="pt-2 border-t border-indigo-200/50 flex items-center justify-between text-xs">
                <span className="text-slate-500">(-) Contas a Vencer no Mês:</span>
                <span className="font-bold text-slate-700 dark:text-slate-300">R$ {totalContasPendentes.toFixed(2)}</span>
              </div>

              <div className="pt-2 border-t border-indigo-200/50 flex items-center justify-between">
                <div>
                  <span className="text-xs font-black uppercase text-indigo-950 dark:text-indigo-200 block">
                    Disponível Real Líquido
                  </span>
                  <span className="text-[10px] text-slate-500">Saldo Livre após Repasse & Contas</span>
                </div>
                <span className="text-xl font-black text-indigo-600 dark:text-indigo-400">
                  R$ {Math.max(0, posicao.saldoTotalDisponivel - posicao.repasseLiquidoAPagar - totalContasPendentes).toFixed(2)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* COLUNA DIREITA: CONTAS A VENCER (LARGURA 5/12) (SCREENSHOT 2 & 3) */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 md:p-8 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-6">
            
            {/* Header de Contas a Vencer */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-200/60">
                  <CalendarDays className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">
                    Contas a Vencer
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Próximos compromissos
                  </p>
                </div>
              </div>

              {canAccessTab(currentUser, 'contas-pagar') && (
                <button
                  onClick={() => onNavigateTab('contas-pagar')}
                  className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1 cursor-pointer"
                >
                  Gerenciar <ArrowRight className="h-3 w-3" />
                </button>
              )}
            </div>

            {/* Conteúdo de Contas: Card com Checkmark ou Lista */}
            {contasPendentes.length === 0 ? (
              <div className="py-12 px-6 rounded-2xl text-center space-y-2">
                <div className="h-12 w-12 rounded-full border-2 border-emerald-500 text-emerald-500 flex items-center justify-center mx-auto mb-3">
                  <Check className="h-6 w-6 stroke-[3]" />
                </div>
                <h4 className="text-sm font-black text-slate-800 dark:text-slate-200">
                  Nenhum pagamento pendente no momento!
                </h4>
                <p className="text-xs text-slate-400 max-w-xs mx-auto">
                  Todas as contas agendadas da sua congregação foram quitadas.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {contasPendentes.map(c => (
                  <div key={c.id} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-850 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between">
                    <div>
                      <span className="font-extrabold text-xs text-slate-900 dark:text-white block">{c.fornecedor}</span>
                      <span className="text-[10px] text-slate-500">Vence em {c.vencimento} • {c.categoria}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-black text-slate-900 dark:text-white block">R$ {c.valor.toFixed(2)}</span>
                      {canGerirContas && (
                        <button
                          onClick={async () => {
                            setErroOperacao(null);
                            try {
                              await onPayContaPagar(c.id, c.formaPagamento || 'PIX', c.meioPagamento || 'CONTA_BANCARIA');
                            } catch (err: any) {
                              setErroOperacao(err?.message || 'Não foi possível baixar a conta por regra de custódia/competência.');
                            }
                          }}
                          className="text-[10px] text-emerald-600 hover:underline font-bold cursor-pointer"
                        >
                          Pagar Conta
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Rodapé de Contas */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
              <span>Compromissos pendentes: <strong>{contasPendentes.length}</strong></span>
              <span>Total a pagar: <strong>R$ {totalContasPendentes.toFixed(2)}</strong></span>
            </div>
          </div>
        </div>
      </div>

      {/* 7. DOIS CARDS DE AÇÃO INFERIORES: CUIDAR DA IGREJA & PRECISO DE AJUDA (SCREENSHOT 3) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
        {/* Card 1: Cuidar da Igreja (Patrimônio) */}
        {(canAccessTab(currentUser, 'patrimonio') || canGerirPatrimonio) && (
        <div 
          onClick={() => onNavigateTab('patrimonio')}
          className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm hover:shadow-md transition flex items-center justify-between cursor-pointer group"
        >
          <div className="flex items-center gap-3.5">
            <div className="h-12 w-12 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition">
              <Box className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                Cuidar da Igreja (Patrimônio)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Cadastrar bens, equipamentos e instrumentos
              </p>
            </div>
          </div>

          <div className="h-8 w-8 rounded-full bg-slate-100 dark:bg-slate-800 group-hover:bg-amber-500 group-hover:text-white text-slate-500 flex items-center justify-center transition shrink-0">
            <ChevronRight className="h-4 w-4" />
          </div>
        </div>
        )}

        {/* Card 2: Preciso de Ajuda */}
        <div 
          onClick={() => setActiveModal('AJUDA')}
          className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm hover:shadow-md transition flex items-center justify-between cursor-pointer group"
        >
          <div className="flex items-center gap-3.5">
            <div className="h-12 w-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition">
              <HelpCircle className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                Preciso de Ajuda
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Dúvidas de lançamento ou suporte com a Sede
              </p>
            </div>
          </div>

          <div className="h-8 w-8 rounded-full bg-slate-100 dark:bg-slate-800 group-hover:bg-blue-600 group-hover:text-white text-slate-500 flex items-center justify-center transition shrink-0">
            <ChevronRight className="h-4 w-4" />
          </div>
        </div>
      </div>

      {/* MODAL DE AJUDA / SUPORTE COM A SEDE */}
      {activeModal === 'AJUDA' && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4 text-left">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <HelpCircle className="h-5 w-5 text-blue-600" />
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Suporte com a Tesouraria da Sede</h3>
              </div>
              <button onClick={() => setActiveModal(null)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-2">
              <p>Para dúvidas de conciliação, repasse regimental dos 30% ou malote de envelopes físicos:</p>
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl space-y-1">
                <p><strong>Tesouraria Geral da Sede:</strong> adbrasparaibatesourariasede@gmail.com</p>
                <p><strong>Admin Geral:</strong> nelson.aline@gmail.com</p>
                <p><strong>WhatsApp de Plantão:</strong> (83) 98888-0000</p>
              </div>
            </div>
            <button
              onClick={() => setActiveModal(null)}
              className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-xs"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {/* MODAL TRANSFERÊNCIA INTERNA ENTRE CUSTÓDIAS (NEUTRA) */}
      {activeModal === 'SUPRIR_CAIXA' && canTransferirCustodia && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 mb-4">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <ArrowLeftRight className="h-5 w-5 text-blue-600" />
                Transferência Interna entre Custódias
              </h3>
              <button onClick={() => setActiveModal(null)} className="p-1 rounded-xl text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSalvarSuprimento} className="space-y-4">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setSuprirDirecao('BANCO_PARA_CAIXA')}
                  className={`p-3 rounded-xl border font-bold text-left cursor-pointer ${
                    suprirDirecao === 'BANCO_PARA_CAIXA'
                      ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30 text-blue-800 dark:text-blue-200'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <span className="block">Banco/PIX → Cofre</span>
                  <span className="text-[10px] text-slate-400 font-normal">Disp: R$ {posicao.saldoAtualBanco.toFixed(2)}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSuprirDirecao('CAIXA_PARA_BANCO')}
                  className={`p-3 rounded-xl border font-bold text-left cursor-pointer ${
                    suprirDirecao === 'CAIXA_PARA_BANCO'
                      ? 'border-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <span className="block">Cofre → Banco/PIX</span>
                  <span className="text-[10px] text-slate-400 font-normal">Disp: R$ {posicao.saldoAtualFisico.toFixed(2)}</span>
                </button>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 text-[11px] text-slate-500">
                Movimentação neutra entre contas da mesma congregação: <strong>não infla receitas</strong> e <strong>não altera base de repasse (30%)</strong>.
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">Valor da Transferência (R$)</label>
                <input 
                  type="text"
                  placeholder="0,00"
                  value={suprirValor}
                  onChange={(e) => setSuprirValor(e.target.value)}
                  required
                  className="w-full text-lg font-black p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">Motivo / Comprovante Interno</label>
                <input 
                  type="text"
                  placeholder="Ex: Depósito bancário de numerário do cofre"
                  value={suprirDesc}
                  onChange={(e) => setSuprirDesc(e.target.value)}
                  className="w-full text-xs p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-md shadow-blue-600/20 cursor-pointer"
                >
                  Confirmar Transferência
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL REPASSE INSTITUCIONAL À SEDE (30%) */}
      {activeModal === 'TRANSFERENCIA_SEDE' && canLancarDespesa && (() => {
        const formatBRL = (v: number) =>
          (Number.isFinite(v) ? v : 0).toLocaleString('pt-BR', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
          });
        const jaTransferido = posicao.repasseJaCompensado ?? posicao.creditoAplicado;
        const repasseLiquidado = Boolean(posicao.repasseQuitado || posicao.repasseLiquidoAPagar <= 0);
        const parsedTransfVal = parseFloat(
          (transfSedeValor || '0').replace('R$', '').trim().replace(/\./g, '').replace(',', '.')
        );
        const canSubmitTransf = Number.isFinite(parsedTransfVal) && parsedTransfVal > 0;

        return (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 md:p-8 max-w-4xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-5 my-8 text-left">

              {/* Header do Modal */}
              <div className="flex items-start justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <Landmark className="h-6 w-6 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <div>
                    <h3 className="text-lg font-black text-slate-900 dark:text-white leading-tight">
                      Repasse Institucional à Sede — {selectedMes}
                    </h3>
                    <p className="text-xs text-slate-400 font-medium mt-0.5">
                      Cálculo Preventivo &amp; Amortização Regimental
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  ✕ Fechar
                </button>
              </div>

              {/* Box Resumo do Cálculo de Repasse */}
              <div className="bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 md:p-5 space-y-3">
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400 font-medium">
                      Total de Receitas no Mês:
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      R$ {formatBRL(posicao.totalEntradasAtivas)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400 font-medium">
                      (-) Receitas Isentas (Obras/Campanhas):
                    </span>
                    <span className="font-medium text-slate-500 dark:text-slate-400">
                      -R$ {formatBRL(posicao.receitasIsentasRepasse)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      (=) Base Elegível de Repasse:
                    </span>
                    <span className="font-black text-indigo-600 dark:text-indigo-400">
                      R$ {formatBRL(posicao.baseCalculoRepasse)}
                    </span>
                  </div>
                </div>

                <div className="border-t border-slate-200/80 dark:border-slate-700/80 pt-3 flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400 font-medium">
                    Alíquota Regimental Vigente:
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-black text-slate-800 dark:text-slate-200 text-[11px]">
                    30%
                  </span>
                </div>

                {/* Subcards: Repasse Constituído & Já Transferido */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 rounded-xl p-3.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      REPASSE CONSTITUÍDO
                    </span>
                    <span className="text-sm font-black text-slate-900 dark:text-white mt-0.5 block">
                      R$ {formatBRL(posicao.repasseDevidoBruto)}
                    </span>
                  </div>

                  <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 rounded-xl p-3.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      JÁ TRANSFERIDO
                    </span>
                    <span className="text-sm font-black text-emerald-600 dark:text-emerald-400 mt-0.5 block">
                      R$ {formatBRL(jaTransferido)}
                    </span>
                  </div>
                </div>

                {/* Subcard Destaque: Saldo Restante a Transferir */}
                <div className="bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/90 dark:border-indigo-900 rounded-xl p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-black uppercase tracking-wide text-indigo-700 dark:text-indigo-300 block">
                      SALDO RESTANTE A TRANSFERIR
                    </span>
                    <span className="text-[11px] text-indigo-500 dark:text-indigo-400 mt-0.5 block">
                      {repasseLiquidado
                        ? '✓ Repasse integralmente liquidado — sem valor pendente nesta competência'
                        : 'Valor líquido pendente para quitação nesta competência'}
                    </span>
                  </div>
                  <span className={`text-lg md:text-xl font-black shrink-0 ${
                    repasseLiquidado
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-indigo-700 dark:text-indigo-300'
                  }`}>
                    R$ {formatBRL(posicao.repasseLiquidoAPagar)}
                  </span>
                </div>

                {posicao.creditoAdiantamentoDisponivel > 0 && (
                  <label className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-700/80 text-xs cursor-pointer">
                    <span className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={aplicarCreditoAdiantamento}
                        onChange={(e) => setAplicarCreditoAdiantamento(e.target.checked)}
                      />
                      <span>Amortizar Crédito de Adiantamento Disponível</span>
                    </span>
                    <span className="font-black text-emerald-600 dark:text-emerald-400">
                      R$ {formatBRL(posicao.creditoAdiantamentoDisponivel)}
                    </span>
                  </label>
                )}
              </div>

              <form onSubmit={handleSalvarTransferenciaSede} className="space-y-4">
                {/* Linha 2 Colunas: Valor a Transferir & Forma de Transferência */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Valor a Transferir (R$)
                    </label>
                    <input
                      type="text"
                      placeholder="0,00"
                      value={transfSedeValor}
                      onChange={(e) => setTransfSedeValor(e.target.value)}
                      required
                      className="w-full text-sm font-bold p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Forma de Transferência
                    </label>
                    <select
                      value={transfSedeForma}
                      onChange={(e) => setTransfSedeForma(e.target.value)}
                      className="w-full text-xs font-bold p-3.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                    >
                      <option value="PIX (Conta Oficial da Sede)">PIX (Conta Oficial da Sede)</option>
                      <option value="Transferência Bancária (TED/DOC)">Transferência Bancária (TED/DOC)</option>
                      <option value="Dinheiro Físico (Entrega na Sede)">Dinheiro Físico (Entrega na Sede)</option>
                    </select>
                  </div>
                </div>

                {/* Tipo do Lançamento de Repasse */}
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                    Tipo do Lançamento de Repasse
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setTransfSedeTipo('CORRENTE')}
                      className={`py-2.5 px-4 rounded-xl text-xs font-bold border transition cursor-pointer text-center ${
                        transfSedeTipo === 'CORRENTE'
                          ? 'border-indigo-400 bg-indigo-50/40 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-300 dark:ring-indigo-800'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      Repasse Corrente ({selectedMes})
                    </button>

                    <button
                      type="button"
                      onClick={() => setTransfSedeTipo('ADIANTAMENTO')}
                      className={`py-2.5 px-4 rounded-xl text-xs font-bold border transition cursor-pointer text-center ${
                        transfSedeTipo === 'ADIANTAMENTO'
                          ? 'border-indigo-400 bg-indigo-50/40 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-300 dark:ring-indigo-800'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      Adiantamento Regimental (Crédito)
                    </button>
                  </div>
                </div>

                {/* Comprovante da Transferência */}
                <div className="space-y-3">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                    Comprovante da Transferência
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setTransfSedeComprovanteTipo('ANEXO_DIGITAL')}
                      className={`py-2.5 px-4 rounded-xl text-xs font-bold border flex items-center justify-center gap-2 transition cursor-pointer ${
                        transfSedeComprovanteTipo === 'ANEXO_DIGITAL'
                          ? 'border-indigo-400 bg-indigo-50/40 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-300 dark:ring-indigo-800'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <Paperclip className="h-3.5 w-3.5" />
                      <span>Anexo Digital (PDF/Foto)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setTransfSedeComprovanteTipo('ENVELOPE_FISICO')}
                      className={`py-2.5 px-4 rounded-xl text-xs font-bold border flex items-center justify-center gap-2 transition cursor-pointer ${
                        transfSedeComprovanteTipo === 'ENVELOPE_FISICO'
                          ? 'border-indigo-400 bg-indigo-50/40 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-300 dark:ring-indigo-800'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span>No Envelope Físico</span>
                    </button>
                  </div>

                  {transfSedeComprovanteTipo === 'ANEXO_DIGITAL' && (
                    <div className="flex items-center gap-2.5">
                      <label className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-750 flex items-center justify-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer transition">
                        <Upload className="h-4 w-4 text-slate-400" />
                        <span>{transfSedeComprovanteNome ? `Arquivo: ${transfSedeComprovanteNome}` : 'Selecionar Arquivo'}</span>
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          className="hidden"
                          onChange={(e) => {
                            if (e.target.files?.[0]) setTransfSedeComprovanteNome(e.target.files[0].name);
                          }}
                        />
                      </label>

                      <label className="py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-750 flex items-center justify-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer transition shrink-0">
                        <Camera className="h-4 w-4 text-slate-500" />
                        <span>Foto</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          className="hidden"
                          onChange={(e) => {
                            if (e.target.files?.[0]) setTransfSedeComprovanteNome(e.target.files[0].name);
                          }}
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* Botões do Rodapé */}
                <div className="flex items-center justify-end gap-4 pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="px-4 py-2.5 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer transition"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={!canSubmitTransf}
                    className="px-5 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 disabled:bg-indigo-300 disabled:cursor-not-allowed text-white text-xs font-bold flex items-center gap-2 transition shadow-sm cursor-pointer"
                  >
                    <Check className="h-4 w-4" />
                    <span>Registrar Pagamento de Repasse</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* MODAL RECEBER DINHEIRO (LANÇAR ENTRADA NO CAIXA - SCREENSHOT ATUALIZADO) */}
      {activeModal === 'RECEBER' && canLancarReceita && (() => {
        const isIsentoRepasse = isReceitaIsentaRepasse(
          newRecDestinacaoCategoria || newRecCategoriaEntrada
        );

        return (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 md:p-8 max-w-4xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-5 my-8 text-left">
              
              {/* Header do Modal */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <span className="text-[#009966] text-2xl font-black">$</span>
                  <span>Lançar Entrada no Caixa</span>
                </h3>
                <button 
                  type="button" 
                  onClick={() => setActiveModal(null)} 
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  ✕ Fechar
                </button>
              </div>

              <form onSubmit={handleSalvarReceita} className="space-y-4">
                {/* 1. Categoria de Entrada */}
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                    Categoria de Entrada
                  </label>
                  <select
                    value={newRecCategoriaEntrada}
                    onChange={(e) => setNewRecCategoriaEntrada(e.target.value)}
                    className="w-full text-xs font-bold p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#009966] cursor-pointer"
                  >
                    <option value="Outras Entradas">Outras Entradas</option>
                    <option value="Dízimos">Dízimos</option>
                    <option value="Ofertas">Ofertas</option>
                    <option value="Arrecadação de Culto">Arrecadação de Culto</option>
                    <option value="Campanhas e Construção">Campanhas e Construção</option>
                    <option value="Eventos / Cantina">Eventos / Cantina</option>
                  </select>
                </div>

                {/* 2. Destinação / Finalidade do Recurso */}
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                    Destinação / Finalidade do Recurso
                  </label>
                  <select
                    value={newRecDestinacaoRecurso}
                    onChange={(e) => setNewRecDestinacaoRecurso(e.target.value)}
                    className="w-full text-xs font-bold p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#009966] cursor-pointer"
                  >
                    <option value="Geral / Livre Aplicação">Geral / Livre Aplicação</option>
                    <option value="Construção / Reforma">Construção / Reforma</option>
                    <option value="Missões / SEMAD">Missões / SEMAD</option>
                    <option value="Departamento Infantil (Kids)">Departamento Infantil (Kids)</option>
                    <option value="Departamento Feminino (CIBE)">Departamento Feminino (CIBE)</option>
                    <option value="Departamento de Jovens (UMADBRÁS)">Departamento de Jovens (UMADBRÁS)</option>
                    <option value="Departamento de Varões (UVADBRÁS)">Departamento de Varões (UVADBRÁS)</option>
                    <option value="Ação Social / Socorro aos Necessitados">Ação Social / Socorro aos Necessitados</option>
                    <option value="Escola Bíblica Dominical (EBD)">Escola Bíblica Dominical (EBD)</option>
                  </select>
                </div>

                {/* 3. Banner de Isenção / Incidência de Repasse */}
                <div className={`rounded-xl px-4 py-2.5 flex items-center justify-between text-xs font-bold ${
                  isIsentoRepasse
                    ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200/90 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300'
                    : 'bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/90 dark:border-blue-900/60 text-blue-800 dark:text-blue-300'
                }`}>
                  <div className="flex items-center gap-2">
                    <span className="flex items-center gap-1 text-emerald-500 font-black text-sm">
                      ● ●
                    </span>
                    <span className="uppercase tracking-wide font-extrabold text-[11px]">
                      {isIsentoRepasse ? 'ISENTO DE REPASSE — 0%' : 'INCIDÊNCIA DE REPASSE — 30%'}
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    {isIsentoRepasse ? 'Destinação Vinculada' : 'Repasse Estatutário à Sede'}
                  </span>
                </div>

                {/* 4. Linha com 2 Colunas: Valor (R$) e Data */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Valor (R$)
                    </label>
                    <input 
                      type="text"
                      placeholder="0,00"
                      value={newRecValor}
                      onChange={(e) => setNewRecValor(e.target.value)}
                      required
                      className="w-full text-base font-bold p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-emerald-600 dark:text-emerald-400 focus:outline-none focus:ring-2 focus:ring-[#009966]"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Data
                    </label>
                    <input 
                      type="date"
                      value={newRecData}
                      onChange={(e) => setNewRecData(e.target.value)}
                      required
                      className="w-full text-xs font-bold p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#009966] cursor-pointer"
                    />
                  </div>
                </div>

                {/* 5. Box de Forma de Pagamento e Meio Financeiro */}
                <div className="border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 md:p-5 space-y-4 bg-white dark:bg-slate-900">
                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Forma de Pagamento
                    </label>
                    <select
                      value={newRecForma}
                      onChange={(e) => {
                        const val = e.target.value;
                        setNewRecForma(val);
                        if (val.toLowerCase().includes('dinheiro') || val.toLowerCase().includes('espécie')) {
                          setNewRecMeioFinanceiro('CAIXA_FISICO');
                        } else if (val.toLowerCase().includes('pix') || val.toLowerCase().includes('transferência') || val.toLowerCase().includes('ted') || val.toLowerCase().includes('doc')) {
                          setNewRecMeioFinanceiro('CONTA_BANCARIA');
                        }
                      }}
                      className="w-full text-xs font-bold p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#009966] cursor-pointer"
                    >
                      <option value="Dinheiro Físico">Dinheiro Físico</option>
                      <option value="PIX">PIX</option>
                      <option value="Transferência Bancária (TED/DOC)">Transferência Bancária (TED/DOC)</option>
                      <option value="Cartão de Débito">Cartão de Débito</option>
                      <option value="Cartão de Crédito">Cartão de Crédito</option>
                      <option value="Boleto Bancário">Boleto Bancário</option>
                      <option value="Misto / A Definir">Misto / A Definir</option>
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-2">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        Onde o dinheiro entrou? (Meio Financeiro)
                      </label>
                      <span className="text-[11px] text-slate-400 font-medium">Segregação de Saldos</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setNewRecMeioFinanceiro('CAIXA_FISICO')}
                        className={`py-3 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition ${
                          newRecMeioFinanceiro === 'CAIXA_FISICO'
                            ? 'bg-[#009966] text-white shadow-sm'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-750'
                        }`}
                      >
                        <span className="text-base">💸</span>
                        <span>Caixa Físico (Cofre)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setNewRecMeioFinanceiro('CONTA_BANCARIA')}
                        className={`py-3 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition ${
                          newRecMeioFinanceiro === 'CONTA_BANCARIA'
                            ? 'bg-[#009966] text-white shadow-sm'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-750'
                        }`}
                      >
                        <Landmark className="h-4 w-4" />
                        <span>Conta Bancária / PIX</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* 6. Linha com 2 Colunas: Culto / Ocasião e Destinação / Categoria */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Culto / Ocasião
                    </label>
                    <select
                      value={newRecCulto}
                      onChange={(e) => setNewRecCulto(e.target.value)}
                      className="w-full text-xs font-bold p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#009966] cursor-pointer"
                    >
                      <option value="Culto da Família (Domingo)">Culto da Família (Domingo)</option>
                      <option value="Culto de Doutrina (Terça-Feira)">Culto de Doutrina (Terça-Feira)</option>
                      <option value="Culto de Oração e Libertação (Quinta-Feira)">Culto de Oração e Libertação (Quinta-Feira)</option>
                      <option value="Culto de Jovens (Sábado)">Culto de Jovens (Sábado)</option>
                      <option value="Consagração / Manhã">Consagração / Manhã</option>
                      <option value="Escola Bíblica Dominical (EBD)">Escola Bíblica Dominical (EBD)</option>
                      <option value="Culto de Santa Ceia">Culto de Santa Ceia</option>
                      <option value="Outro / Extraordinário">Outro / Extraordinário</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Destinação / Categoria
                    </label>
                    <select
                      value={newRecDestinacaoCategoria}
                      onChange={(e) => setNewRecDestinacaoCategoria(e.target.value)}
                      className="w-full text-xs font-bold p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#009966] cursor-pointer"
                    >
                      <option value="Dízimos">Dízimos</option>
                      <option value="Ofertas">Ofertas</option>
                      <option value="Oferta de Missões">Oferta de Missões</option>
                      <option value="Campanha de Construção">Campanha de Construção</option>
                      <option value="Vendas / Cantina">Vendas / Cantina</option>
                      <option value="Outras Entradas">Outras Entradas</option>
                    </select>
                  </div>
                </div>

                {/* 7. Descrição / Detalhes (Opcional) */}
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                    Descrição / Detalhes (Opcional)
                  </label>
                  <input 
                    type="text"
                    placeholder="Ex: Oferta de gratidão culto de domingo"
                    value={newRecDesc}
                    onChange={(e) => setNewRecDesc(e.target.value)}
                    className="w-full text-xs p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#009966]"
                  />
                </div>

                {/* 8. Botões de Ação do Rodapé */}
                <div className="flex items-center justify-end gap-3 pt-3">
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="px-5 py-2.5 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer transition"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-xl bg-[#009966] hover:bg-[#008855] text-white text-xs font-black transition shadow-md shadow-emerald-700/20 cursor-pointer"
                  >
                    Salvar Entrada
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* MODAL PAGAR DESPESA (LANÇAR SAÍDA - SCREENSHOT ATUALIZADO) */}
      {activeModal === 'PAGAR' && canLancarDespesa && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 md:p-8 max-w-4xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-5 my-8 text-left">
            
            {/* Header do Modal */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
                <span className="text-rose-600 text-2xl font-black">🧾</span>
                <span>Lançar Saída (Despesa)</span>
              </h3>
              <button 
                type="button" 
                onClick={() => setActiveModal(null)} 
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                ✕ Fechar
              </button>
            </div>

            <form onSubmit={handleSalvarDespesa} className="space-y-4">
              {/* 1. Descrição da Despesa */}
              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Descrição da Despesa
                </label>
                <input 
                  type="text"
                  placeholder="Ex: Compra de lâmpadas para o templo"
                  value={newDespDesc}
                  onChange={(e) => setNewDespDesc(e.target.value)}
                  required
                  className="w-full text-xs font-medium p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              {/* 2. Linha com 2 Colunas: Valor (R$) e Data */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                    Valor (R$)
                  </label>
                  <input 
                    type="text"
                    placeholder="0,00"
                    value={newDespValor}
                    onChange={(e) => setNewDespValor(e.target.value)}
                    required
                    className="w-full text-base font-bold p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                    Data
                  </label>
                  <input 
                    type="date"
                    value={newDespData}
                    onChange={(e) => setNewDespData(e.target.value)}
                    required
                    className="w-full text-xs font-bold p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500 cursor-pointer"
                  />
                </div>
              </div>

              {/* 3. Linha com 2 Colunas: Fornecedor / Estabelecimento e Categoria */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                    Fornecedor / Estabelecimento
                  </label>
                  <input 
                    type="text"
                    placeholder="Ex: Armazém Paraíba"
                    value={newDespFornecedor}
                    onChange={(e) => setNewDespFornecedor(e.target.value)}
                    className="w-full text-xs font-medium p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                    Categoria
                  </label>
                  <select
                    value={newDespCategoria}
                    onChange={(e) => setNewDespCategoria(e.target.value)}
                    className="w-full text-xs font-bold p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500 cursor-pointer"
                  >
                    <option value="Manutenção do Templo">Manutenção do Templo</option>
                    <option value="Água e Energia">Água e Energia</option>
                    <option value="Material de Limpeza / Consumo">Material de Limpeza / Consumo</option>
                    <option value="Ajuda de Custo / Social">Ajuda de Custo / Social</option>
                    <option value="Eventos e Cultos Especiais">Eventos e Cultos Especiais</option>
                    <option value="Repasse Institucional à Sede">Repasse Institucional à Sede</option>
                    <option value="Outras Despesas">Outras Despesas</option>
                  </select>
                </div>
              </div>

              {/* 4. Box: De onde saiu o dinheiro? (Meio Financeiro) e Como foi pago? */}
              <div className="border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 md:p-5 space-y-4 bg-white dark:bg-slate-900">
                <div>
                  <div className="flex items-center justify-between text-xs mb-2">
                    <label className="font-bold text-slate-700 dark:text-slate-300">
                      De onde saiu o dinheiro? (Meio Financeiro)
                    </label>
                    <span className="text-[11px] text-slate-400 font-medium">Segregação de Saldos</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setNewDespMeioFinanceiro('CAIXA_FISICO');
                        setNewDespForma('Dinheiro Físico');
                      }}
                      className={`py-3 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition border ${
                        newDespMeioFinanceiro === 'CAIXA_FISICO'
                          ? 'border-[#009966] bg-emerald-50/40 text-emerald-900 dark:text-emerald-300 shadow-xs'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <span>🔗 💵</span>
                      <span>Caixa Físico (Cofre)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setNewDespMeioFinanceiro('CONTA_BANCARIA');
                        setNewDespForma('PIX');
                      }}
                      className={`py-3 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition border ${
                        newDespMeioFinanceiro === 'CONTA_BANCARIA'
                          ? 'border-blue-600 bg-blue-50/40 text-blue-900 dark:text-blue-300 shadow-xs'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <span>🏛️ 🏦</span>
                      <span>Conta Bancária / PIX</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setNewDespMeioFinanceiro('MISTO');
                        setNewDespForma('Misto (Dinheiro + PIX)');
                      }}
                      className={`py-3 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition border ${
                        newDespMeioFinanceiro === 'MISTO'
                          ? 'border-amber-600 bg-amber-50/40 text-amber-900 dark:text-amber-300 shadow-xs'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <span>💵 + PIX Misto (Rateio)</span>
                    </button>
                  </div>
                </div>

                {newDespMeioFinanceiro === 'MISTO' ? (
                  <div className="p-4 rounded-xl bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-3">
                    <p className="text-[11px] font-bold text-amber-900 dark:text-amber-200">
                      Rateio Obrigatório por Custódia — cada parcela será validada contra seu respectivo saldo e lançada separadamente:
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                          Parcela em Dinheiro Físico (Disp: R$ {posicao.saldoAtualFisico.toFixed(2)})
                        </label>
                        <input
                          type="text"
                          value={newDespMistoDinheiro}
                          onChange={(e) => setNewDespMistoDinheiro(e.target.value)}
                          placeholder="0,00"
                          required
                          className="w-full text-xs font-bold p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                          Parcela em PIX / Banco (Disp: R$ {posicao.saldoAtualBanco.toFixed(2)})
                        </label>
                        <input
                          type="text"
                          value={newDespMistoPix}
                          onChange={(e) => setNewDespMistoPix(e.target.value)}
                          placeholder="0,00"
                          required
                          className="w-full text-xs font-bold p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Como foi pago? (Forma de Pagamento)
                    </label>
                    <select
                      value={newDespForma}
                      onChange={(e) => setNewDespForma(e.target.value)}
                      className="w-full text-xs font-bold p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500 cursor-pointer"
                    >
                      <option value="Dinheiro Físico">Dinheiro Físico</option>
                      <option value="PIX">PIX</option>
                      <option value="Transferência Bancária (TED/DOC)">Transferência Bancária (TED/DOC)</option>
                      <option value="Cartão de Débito">Cartão de Débito</option>
                      <option value="Cartão de Crédito">Cartão de Crédito</option>
                      <option value="Boleto Bancário">Boleto Bancário</option>
                      <option value="Cheque">Cheque</option>
                    </select>
                  </div>
                )}
              </div>

              {/* 5. Box: Comprovante do Pagamento */}
              <div className="border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 md:p-5 space-y-4 bg-white dark:bg-slate-900">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                  Comprovante do Pagamento
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => setNewDespComprovanteTipo('FOTO_PDF')}
                    className={`py-3 px-4 rounded-xl font-bold text-xs flex flex-col items-center justify-center gap-1 cursor-pointer transition border ${
                      newDespComprovanteTipo === 'FOTO_PDF'
                        ? 'border-2 border-emerald-500 text-emerald-800 dark:text-emerald-300 bg-emerald-50/20'
                        : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <Camera className="h-4 w-4" />
                    <span>Foto / PDF</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setNewDespComprovanteTipo('ENVELOPE')}
                    className={`py-3 px-4 rounded-xl font-bold text-xs flex flex-col items-center justify-center gap-1 cursor-pointer transition border ${
                      newDespComprovanteTipo === 'ENVELOPE'
                        ? 'border-2 border-emerald-500 text-emerald-800 dark:text-emerald-300 bg-emerald-50/20'
                        : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <FileText className="h-4 w-4" />
                    <span>Envelope Físico</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setNewDespComprovanteTipo('DEPOIS')}
                    className={`py-3 px-4 rounded-xl font-bold text-xs flex flex-col items-center justify-center gap-1 cursor-pointer transition border ${
                      newDespComprovanteTipo === 'DEPOIS'
                        ? 'border-2 border-emerald-500 text-emerald-800 dark:text-emerald-300 bg-emerald-50/20'
                        : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <AlertCircle className="h-4 w-4" />
                    <span>Anexar Depois</span>
                  </button>
                </div>

                {newDespComprovanteTipo === 'FOTO_PDF' && (
                  <label className="w-full py-3 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-750 cursor-pointer transition">
                    <Upload className="h-4 w-4 text-slate-400" />
                    <span>{newDespComprovanteNome ? `Arquivo: ${newDespComprovanteNome}` : 'Selecionar Arquivo ou Foto'}</span>
                    <input 
                      type="file" 
                      className="hidden" 
                      onChange={(e) => { 
                        if (e.target.files?.[0]) setNewDespComprovanteNome(e.target.files[0].name); 
                      }} 
                    />
                  </label>
                )}
              </div>

              {/* 6. Botões de Ação do Rodapé */}
              <div className="flex items-center justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="px-5 py-2.5 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black transition shadow-md shadow-rose-600/20 cursor-pointer"
                >
                  Salvar Saída
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL APURAR CULTO / FECHAMENTO DE CULTO (SCREENSHOT ATUALIZADO) */}
      {activeModal === 'APURAR_CULTO' && (canGerarCulto || canConferirCulto) && (() => {
        const cleanFisico = apuracaoFisicoDinheiro.replace('R$', '').trim().replace(/\./g, '').replace(',', '.');
        const cleanBanco = apuracaoBancoPix.replace('R$', '').trim().replace(/\./g, '').replace(',', '.');
        const valFisico = parseFloat(cleanFisico || '0');
        const valBanco = parseFloat(cleanBanco || '0');
        const totalReuniao = valFisico + valBanco;

        return (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 md:p-8 max-w-4xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-6 my-8 text-left">
              
              {/* Header Dark Superior */}
              <div className="bg-[#101828] text-white p-6 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-400 font-bold mb-1">
                    <span>AD BRÁs - NOVA REPÚBLICA - JOÃO PESSOA</span>
                    <span>•</span>
                    <span className="px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 font-mono text-[10px]">HML-2026-051</span>
                  </div>
                  <h3 className="text-2xl font-black text-white">Fechamento de Culto</h3>
                </div>
                <button 
                  type="button" 
                  onClick={() => setActiveModal(null)} 
                  className="text-slate-400 hover:text-white p-2 rounded-xl bg-white/10 text-xs font-bold self-end sm:self-auto cursor-pointer"
                >
                  ✕ Fechar
                </button>
              </div>

              {/* Subtabs de Navegação */}
              <div className="flex items-center gap-6 border-b border-slate-200 dark:border-slate-800 pb-2 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setApuracaoSubtab('NOVO')}
                  className={`pb-2 flex items-center gap-1.5 cursor-pointer ${
                    apuracaoSubtab === 'NOVO'
                      ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600'
                      : 'text-slate-400 hover:text-slate-600'
                  }`}
                >
                  <span>⛪</span> Novo Fechamento
                </button>
                <button
                  type="button"
                  onClick={() => setApuracaoSubtab('HISTORICO')}
                  className={`pb-2 flex items-center gap-1.5 cursor-pointer ${
                    apuracaoSubtab === 'HISTORICO'
                      ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600'
                      : 'text-slate-400 hover:text-slate-600'
                  }`}
                >
                  <span>🕒</span> Histórico de Sessões ({sessoesCultoUnidade.length})
                </button>
              </div>

              {apuracaoSubtab === 'HISTORICO' ? (
                <div className="space-y-3">
                  {sessoesCultoUnidade.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                      Nenhuma sessão de fechamento ou conferência registrada até o momento.
                    </div>
                  ) : (
                    sessoesCultoUnidade.map(s => (
                      <div key={s.id} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                              s.proposito === 'GERAR'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                            }`}>
                              {s.proposito === 'GERAR' ? 'RECEITA GERADA' : 'CONFERÊNCIA ESPELHO'}
                            </span>
                            <strong className="text-slate-900 dark:text-white">{s.culto}</strong>
                          </div>
                          <span className="text-[11px] text-slate-500 block mt-1">
                            Data: {s.data} • Por: {s.criadoPor} {s.observacao ? `• ${s.observacao}` : ''}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="font-black text-slate-900 dark:text-white block">
                            Físico: R$ {s.valorFisico.toFixed(2)} | PIX: R$ {s.valorBanco.toFixed(2)}
                          </span>
                          {typeof s.divergenciaDetectada === 'number' && s.divergenciaDetectada > 0 && (
                            <span className="text-[10px] font-bold text-amber-600">
                              Divergência detectada: R$ {s.divergenciaDetectada.toFixed(2)}
                            </span>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ) : (
              <form onSubmit={handleSalvarApuracao} className="space-y-5">
                {apuracaoConferenciaResumo && (
                  <div className={`p-4 rounded-2xl border text-xs space-y-2 ${
                    apuracaoConferenciaResumo.difFisico === 0 && apuracaoConferenciaResumo.difBanco === 0
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 text-emerald-900 dark:text-emerald-200'
                      : 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 text-amber-900 dark:text-amber-200'
                  }`}>
                    <strong className="block font-black">
                      Conferência Espelho Registrada — {apuracaoConferenciaResumo.culto} ({apuracaoConferenciaResumo.data})
                    </strong>
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div>Físico Lançado: R$ {apuracaoConferenciaResumo.esperadoFisico.toFixed(2)} | Contado: R$ {apuracaoConferenciaResumo.informadoFisico.toFixed(2)} (Dif: R$ {apuracaoConferenciaResumo.difFisico.toFixed(2)})</div>
                      <div>PIX Lançado: R$ {apuracaoConferenciaResumo.esperadoBanco.toFixed(2)} | Contado: R$ {apuracaoConferenciaResumo.informadoBanco.toFixed(2)} (Dif: R$ {apuracaoConferenciaResumo.difBanco.toFixed(2)})</div>
                    </div>
                    <span className="block text-[10px] opacity-80">Nenhuma receita duplicada foi gerada no modo Conferência.</span>
                  </div>
                )}
                
                {/* 1. Propósito deste Fechamento */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                      Propósito deste Fechamento
                    </label>
                    <span className="text-[11px] text-blue-600 dark:text-blue-400 font-semibold cursor-pointer hover:underline">
                      Proteção contra Duplicidade
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {canGerarCulto ? (
                      <div 
                        onClick={() => setapuracaoProposito('GERAR')}
                        className={`p-4 rounded-2xl border cursor-pointer transition flex items-start gap-3 ${
                          apuracaoProposito === 'GERAR'
                            ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30 ring-1 ring-blue-600'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'
                        }`}
                      >
                        <input 
                          type="radio" 
                          name="proposito" 
                          checked={apuracaoProposito === 'GERAR'} 
                          onChange={() => setapuracaoProposito('GERAR')}
                          className="mt-1 accent-blue-600"
                        />
                        <div>
                          <span className="font-extrabold text-xs text-slate-900 dark:text-white block">
                            A) Registrar e Gerar Receitas
                          </span>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                            As ofertas do culto ainda <strong>não</strong> foram lançadas no sistema. Gerar entradas segregadas.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-start gap-3 opacity-75">
                        <Lock className="h-4 w-4 text-slate-400 mt-1 shrink-0" />
                        <div>
                          <span className="font-extrabold text-xs text-slate-500 dark:text-slate-400 block">
                            A) Gerar Receitas (Restrito à Sede)
                          </span>
                          <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                            Tesouraria de congregação opera exclusivamente no modo <strong>Conferência Espelho</strong>.
                          </p>
                        </div>
                      </div>
                    )}

                    <div 
                      onClick={() => setapuracaoProposito('CONFERIR')}
                      className={`p-4 rounded-2xl border cursor-pointer transition flex items-start gap-3 ${
                        (canGerarCulto ? apuracaoProposito === 'CONFERIR' : true)
                          ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30 ring-1 ring-blue-600'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'
                      }`}
                    >
                      <input 
                        type="radio" 
                        name="proposito" 
                        checked={canGerarCulto ? apuracaoProposito === 'CONFERIR' : true} 
                        onChange={() => setapuracaoProposito('CONFERIR')}
                        className="mt-1 accent-blue-600"
                      />
                      <div>
                        <span className="font-extrabold text-xs text-slate-900 dark:text-white block">
                          B) Apenas Conferir Lançamentos
                        </span>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                          Os dízimos/ofertas já foram lançados individualmente. Fechamento atuará como <strong>conferência/espelho</strong>.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Data do Culto e Identificação */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Data do Culto *
                    </label>
                    <input 
                      type="date"
                      value={apuracaoData}
                      onChange={(e) => setApuracaoData(e.target.value)}
                      required
                      className="w-full text-xs font-bold p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Identificação do Culto / Reunião *
                    </label>
                    <select
                      value={apuracaoCultoTipo}
                      onChange={(e) => setApuracaoCultoTipo(e.target.value)}
                      className="w-full text-xs font-bold p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer"
                    >
                      <option value="Culto de Celebração (Domingo - Noite)">Culto de Celebração (Domingo - Noite)</option>
                      <option value="Escola Bíblica Dominical (Domingo - Manhã)">Escola Bíblica Dominical (Domingo - Manhã)</option>
                      <option value="Culto de Doutrina (Terça-Feira)">Culto de Doutrina (Terça-Feira)</option>
                      <option value="Culto de Oração e Libertação (Quinta-Feira)">Culto de Oração e Libertação (Quinta-Feira)</option>
                      <option value="Culto de Jovens (Sábado)">Culto de Jovens (Sábado)</option>
                      <option value="Culto de Santa Ceia do Senhor">Culto de Santa Ceia do Senhor</option>
                      <option value="Reunião Extraordinária">Reunião Extraordinária</option>
                    </select>
                  </div>
                </div>

                {/* 3. Cards de Contagem: Caixa Físico vs Conta Bancária */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Caixa Físico / Cofre */}
                  <div className="border border-emerald-200 dark:border-emerald-900/50 rounded-2xl p-4 md:p-5 space-y-3 bg-emerald-50/20 dark:bg-emerald-950/10">
                    <div className="flex items-center gap-2">
                      <div className="h-7 w-7 rounded-xl bg-emerald-500 text-white flex items-center justify-center font-bold text-xs">$</div>
                      <div>
                        <span className="text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-400 block">CAIXA FÍSICO / COFRE</span>
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200">Total em Dinheiro (Espécie)</span>
                      </div>
                    </div>

                    <input 
                      type="text"
                      placeholder="R$ 0,00"
                      value={apuracaoFisicoDinheiro}
                      onChange={(e) => setApuracaoFisicoDinheiro(e.target.value)}
                      className="w-full text-xl font-black p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <p className="text-[10px] text-slate-400">Cédulas e moedas contadas no gazofilácio/envelopes.</p>
                  </div>

                  {/* Conta Bancária / PIX */}
                  <div className="border border-blue-200 dark:border-blue-900/50 rounded-2xl p-4 md:p-5 space-y-3 bg-blue-50/20 dark:bg-blue-950/10">
                    <div className="flex items-center gap-2">
                      <div className="h-7 w-7 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold text-xs">🏛️</div>
                      <div>
                        <span className="text-[10px] font-black uppercase text-blue-700 dark:text-blue-400 block">CONTA BANCÁRIA</span>
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200">Total em PIX / Bancário</span>
                      </div>
                    </div>

                    <input 
                      type="text"
                      placeholder="R$ 0,00"
                      value={apuracaoBancoPix}
                      onChange={(e) => setApuracaoBancoPix(e.target.value)}
                      className="w-full text-xl font-black p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <p className="text-[10px] text-slate-400">Comprovantes de PIX recebidos durante a reunião.</p>
                  </div>
                </div>

                {/* 4. Arrecadação Total da Reunião (Barra escura inferior) */}
                <div className="bg-[#101828] text-white p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-inner">
                  <div>
                    <span className="text-[10px] font-black uppercase text-slate-400 block">ARRECADAÇÃO TOTAL DA REUNIÃO</span>
                    <span className="text-xs text-slate-300">
                      Dinheiro (R$ {valFisico.toFixed(2)}) + PIX (R$ {valBanco.toFixed(2)})
                    </span>
                  </div>
                  <span className="text-2xl font-black text-emerald-400">
                    R$ {totalReuniao.toFixed(2)}
                  </span>
                </div>

                {/* 5. Observação / Detalhes */}
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                    Observação / Detalhes do Culto (Opcional)
                  </label>
                  <input 
                    type="text"
                    placeholder="Ex: Culto abençoado com batismo e presença de visitantes"
                    value={apuracaoObs}
                    onChange={(e) => setApuracaoObs(e.target.value)}
                    className="w-full text-xs p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>

                {/* 6. Rodapé */}
                <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-400">
                  <span>ADBRAS PARAÍBA • Protocolo de Fechamento de Culto</span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveModal(null)}
                      className="px-4 py-2 font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-xs transition shadow-md shadow-blue-600/20 cursor-pointer"
                    >
                      Concluir Fechamento
                    </button>
                  </div>
                </div>

              </form>
              )}
            </div>
          </div>
        );
      })()}

      {/* MODAL BLOQUEIO DE CUSTÓDIA */}
      {bloqueioCustodia?.ativo && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full border border-rose-300 dark:border-rose-900 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-3 bg-rose-100 dark:bg-rose-950 rounded-2xl">
                <Lock className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Bloqueio de Custódia Financeira
                </h3>
                <span className="text-xs text-rose-600 font-bold">Regulamento AD Brás PB — Saldo Insuficiente</span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-900 dark:text-rose-200 space-y-2">
              <p className="font-semibold">{bloqueioCustodia.mensagem}</p>
              <div className="pt-2 border-t border-rose-200 dark:border-rose-800 grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <span className="text-slate-500 block">Custódia Selecionada:</span>
                  <span className="font-bold">{bloqueioCustodia.meio}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Saldo Disponível:</span>
                  <span className="font-bold text-slate-900 dark:text-white">R$ {bloqueioCustodia.disponivel.toFixed(2)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Valor Solicitado:</span>
                  <span className="font-bold text-rose-600">R$ {bloqueioCustodia.solicitado.toFixed(2)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Déficit a Coletar:</span>
                  <span className="font-bold text-rose-600">R$ {(bloqueioCustodia.solicitado - bloqueioCustodia.disponivel).toFixed(2)}</span>
                </div>
              </div>
            </div>

            <button
              onClick={() => setBloqueioCustodia(null)}
              className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-xs cursor-pointer hover:bg-slate-800 transition"
            >
              Compreendi e Ajustarei o Pagamento
            </button>
          </div>
        </div>
      )}

      {/* MODAL CONTAS A PAGAR */}
      {activeModal === 'CONTAS_PAGAR' && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-lg w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Clock className="h-5 w-5 text-indigo-500" />
                Contas Agendadas da Congregação
              </h3>
              <button onClick={() => setActiveModal(null)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-2">
              {contasPendentes.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">Nenhuma conta pendente no momento.</p>
              ) : (
                contasPendentes.map(c => (
                  <div key={c.id} className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-slate-900 dark:text-white block">{c.fornecedor}</span>
                      <span className="text-[10px] text-slate-400">Vencimento: {c.vencimento} • {c.categoria}</span>
                    </div>
                    <span className="font-black text-slate-900 dark:text-white">R$ {c.valor.toFixed(2)}</span>
                  </div>
                ))
              )}
            </div>
            <button
              onClick={() => setActiveModal(null)}
              className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-xs"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {/* MODAL COMPROVANTES */}
      {activeModal === 'COMPROVANTES' && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Paperclip className="h-5 w-5 text-emerald-500" />
                Comprovantes e Anexos de Despesas
              </h3>
              <button onClick={() => setActiveModal(null)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Todos os comprovantes fiscais e recibos das saídas de {selectedMes} foram devidamente anexados e arquivados para homologação da Sede.
            </p>
            <button
              onClick={() => setActiveModal(null)}
              className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-xs"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {/* MODAL ENVELOPES */}
      {activeModal === 'ENVELOPES' && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <FileText className="h-5 w-5 text-amber-500" />
                Malote de Envelopes Físicos
              </h3>
              <button onClick={() => setActiveModal(null)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Malote mensal em dia. Os envelopes de dízimos e ofertas contados nos cultos são guardados no cofre para entrega física à Tesouraria da Sede no fechamento.
            </p>
            <button
              onClick={() => setActiveModal(null)}
              className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-xs"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {/* MODAL PRESTAÇÃO DE CONTAS */}
      {activeModal === 'PRESTACAO' && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-blue-500" />
                Prestação de Contas — {selectedMes}
              </h3>
              <button onClick={() => setActiveModal(null)} className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-4 bg-slate-50 dark:bg-slate-800 rounded-2xl text-xs space-y-2">
              <p><strong>Status:</strong> {prestacaoAtual?.situacao || 'Em elaboração'}</p>
              <p><strong>Ciência Dirigente Local:</strong> {prestacaoAtual?.vistoDirigenteLocal ? 'Concedida' : 'Pendente'}</p>
              <p><strong>Responsável:</strong> {currentUser.name}</p>
              <p><strong>Unidade:</strong> {currentFilial.name}</p>
              <p><strong>Saldo Físico em Espécie:</strong> R$ {posicao.saldoAtualFisico.toFixed(2)}</p>
              <p><strong>Saldo Bancário / PIX:</strong> R$ {posicao.saldoAtualBanco.toFixed(2)}</p>
              <p><strong>Repasse Líquido à Sede (30%):</strong> R$ {posicao.repasseLiquidoAPagar.toFixed(2)}</p>
              {prestacaoAtual?.hashIntegridade && (
                <p className="font-mono text-[11px] text-indigo-600 dark:text-indigo-400">
                  <strong>Hash SSOT:</strong> {prestacaoAtual.hashIntegridade}
                </p>
              )}
            </div>
            <div className="flex flex-col gap-2">
              {canSubmeter && !competenciaFechada && (
                  <button
                    type="button"
                    onClick={async () => {
                      setErroOperacao(null);
                      try {
                        await onAddPrestacao({
                          filialId: targetFilialId,
                          mesReferencia: selectedMes,
                          observacoes: `Submissão via Painel Tesouraria Fácil (${selectedMes})`
                        });
                        setActiveModal(null);
                      } catch (err: any) {
                        setErroOperacao(err?.message || 'Erro ao submeter prestação.');
                        setActiveModal(null);
                      }
                    }}
                    className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs cursor-pointer"
                  >
                    Submeter Prestação da Competência ({selectedMes})
                  </button>
                )}

              {currentUser.role === 'DIRIGENTE_LOCAL' &&
                prestacaoAtual &&
                !prestacaoAtual.vistoDirigenteLocal &&
                prestacaoAtual.filialId === currentUser.filialId &&
                onDarCienciaDirigente && (
                  <button
                    type="button"
                    onClick={async () => {
                      setErroOperacao(null);
                      try {
                        await onDarCienciaDirigente(prestacaoAtual.id);
                        setActiveModal(null);
                      } catch (err: any) {
                        setErroOperacao(err?.message || 'Não foi possível conceder ciência.');
                        setActiveModal(null);
                      }
                    }}
                    className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs cursor-pointer"
                  >
                    Conceder Ciência Obrigatória (Dirigente Local)
                  </button>
                )}

              {prestacaoAtual &&
                canDevolverPrestacao(currentUser, prestacaoAtual).allowed &&
                onDevolverPrestacao && (
                  !showDevolverForm ? (
                    <button
                      type="button"
                      onClick={() => {
                        setDevolverMotivo('');
                        setShowDevolverForm(true);
                      }}
                      className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs cursor-pointer"
                    >
                      Devolver Prestação para Correção
                    </button>
                  ) : (
                    <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 space-y-2">
                      <label className="text-[11px] font-bold text-rose-800 dark:text-rose-200 block">
                        Motivo obrigatório da devolução *
                      </label>
                      <textarea
                        rows={2}
                        value={devolverMotivo}
                        onChange={(e) => setDevolverMotivo(e.target.value)}
                        placeholder="Informe as divergências ou ajustes necessários..."
                        className="w-full text-xs p-2.5 rounded-xl border border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setShowDevolverForm(false)}
                          className="flex-1 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!devolverMotivo.trim()) {
                              setErroOperacao('Informe o motivo obrigatório para devolver a prestação.');
                              return;
                            }
                            setErroOperacao(null);
                            try {
                              await onDevolverPrestacao(prestacaoAtual.id, devolverMotivo.trim());
                              setShowDevolverForm(false);
                              setDevolverMotivo('');
                              setActiveModal(null);
                            } catch (err: any) {
                              setErroOperacao(err?.message || 'Não foi possível devolver a prestação.');
                            }
                          }}
                          className="flex-1 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black cursor-pointer"
                        >
                          Confirmar Devolução
                        </button>
                      </div>
                    </div>
                  )
                )}

              {canAccessTab(currentUser, 'prestacoes') && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveModal(null);
                    onNavigateTab('prestacoes');
                  }}
                  className="w-full py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs cursor-pointer"
                >
                  Abrir Módulo Completo de Prestações
                </button>
              )}

              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-xs cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
