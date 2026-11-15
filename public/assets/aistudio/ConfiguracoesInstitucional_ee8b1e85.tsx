import React, { useState, useMemo } from 'react';
import { 
  Building2, Save, MapPin, Phone, Mail, FileText, CheckCircle2, RefreshCw, Trash2, 
  AlertTriangle, UserCheck, ShieldCheck, Plus, Building, Landmark, CreditCard, 
  Key, Shield, ChevronDown, ChevronUp, Eye, Check, AlertCircle, Info, Lock, Clock, Calendar
} from 'lucide-react';
import { CONFIG_INSTITUCIONAL, ConfiguracaoInstitucional } from '../config/institucional';
import { Filial, User, StatusContaBancariaFilial, TipoContaBancaria, TipoChavePix } from '../types';
import { SensitiveActionDialog } from './security/SensitiveActionDialog';
import { Permission } from '../lib/permissions';
import { SensitiveActionDetails } from '../services/SecurityService';
import { mascararChavePix, mascararConta } from '../utils/financeiroSegregado';
import { databaseService } from '../lib/databaseService';

interface ConfiguracoesInstitucionalProps {
  config: ConfiguracaoInstitucional;
  onSaveConfig: (newConfig: ConfiguracaoInstitucional) => void;
  filiais: Filial[];
  onSaveFiliais: (newFiliais: Filial[]) => void;
  currentUser?: User;
  currentFilial?: Filial;
}

export default function ConfiguracoesInstitucional({
  config,
  onSaveConfig,
  filiais,
  onSaveFiliais,
  currentUser,
  currentFilial,
}: ConfiguracoesInstitucionalProps) {
  const [formData, setFormData] = useState<ConfiguracaoInstitucional>({ ...config });
  const [filiaisData, setFiliaisData] = useState<Filial[]>([...filiais]);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [activeTab, setActiveTab] = useState<'geral' | 'filiais'>('geral');
  const [expandedBankFilialId, setExpandedBankFilialId] = useState<string | null>(null);

  // Estados para Ativação Financeira Transacional (HML-COR-009)
  const [activatingFilial, setActivatingFilial] = useState<Filial | null>(null);
  const [activationCompetencia, setActivationCompetencia] = useState('2026-10');
  const [activationSaldoTotal, setActivationSaldoTotal] = useState<number>(0);
  const [activationCaixaFisico, setActivationCaixaFisico] = useState<number>(0);
  const [activationBancoCustodia, setActivationBancoCustodia] = useState<number>(0);
  const [activationEvidenciaTipo, setActivationEvidenciaTipo] = useState('EXTRATO_BANCARIO');
  const [activationEvidenciaRef, setActivationEvidenciaRef] = useState('EXTRATO-SETEMBRO-2026');
  const [activationEvidenciaData, setActivationEvidenciaData] = useState('2026-09-30');
  const [activationEvidenciaUrl, setActivationEvidenciaUrl] = useState('');
  const [activationParecer, setActivationParecer] = useState('Ativação financeira homologada com saldo transportado via ERP AD Brás PB');
  const [activationProtocolo, setActivationProtocolo] = useState('CERT-R32-202610');
  const [activationCertificadoPor, setActivationCertificadoPor] = useState('Presbitério / Tesouraria Geral Sede');
  const [activationLoading, setActivationLoading] = useState(false);
  const [activationSuccessMsg, setActivationSuccessMsg] = useState<string | null>(null);

  // Modal para nova filial
  const [isAddingFilial, setIsAddingFilial] = useState(false);
  const [newFilialName, setNewFilialName] = useState('');
  const [newFilialCity, setNewFilialCity] = useState('João Pessoa');
  const [newFilialState, setNewFilialState] = useState('PB');
  const [newFilialDirigente, setNewFilialDirigente] = useState('');
  const [newFilialTesoureiro, setNewFilialTesoureiro] = useState('');
  const [newFilialStatusConta, setNewFilialStatusConta] = useState<StatusContaBancariaFilial>('COMPARTILHADA_SEDE');
  const [newFilialAtivo, setNewFilialAtivo] = useState(true);
  const [newFilialCompetenciaAtivacao, setNewFilialCompetenciaAtivacao] = useState('');

  // Contagem estrita de congregações ativas vs reservadas (HML-COR-001)
  const statsFiliais = useMemo(() => {
    let ativas = 0;
    let reservadas = 0;
    filiaisData.forEach(f => {
      if (f.ativo === false) {
        reservadas++;
      } else {
        ativas++;
      }
    });
    return { ativas, reservadas, total: filiaisData.length };
  }, [filiaisData]);

  const handleChange = (field: keyof ConfiguracaoInstitucional, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    setSavedSuccess(false);
  };

  const handleNestedChange = (parent: 'assinaturasOficiais', child: string, field: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      [parent]: {
        ...prev[parent],
        [child]: {
          ...(prev[parent] as any)[child],
          [field]: value,
        },
      },
    }));
    setSavedSuccess(false);
  };

  const handleFilialChange = (index: number, field: keyof Filial, value: any) => {
    const updated = [...filiaisData];
    updated[index] = { ...updated[index], [field]: value };
    setFiliaisData(updated);
    setSavedSuccess(false);
  };

  const handleAddFilial = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFilialName.trim()) return;

    // Geração estável de ID: busca o maior número existente entre todas as filiais cadastradas
    let maxNum = 0;
    filiaisData.forEach(f => {
      const match = f.id.match(/^FILIAL_(\d+)$/);
      if (match) {
        const n = parseInt(match[1], 10);
        if (n > maxNum) maxNum = n;
      }
    });
    const nextNum = maxNum + 1;
    const newId = `FILIAL_${String(nextNum).padStart(2, '0')}`;

    const newFilialObj: Filial = {
      id: newId,
      name: newFilialName.trim(),
      city: newFilialCity.trim(),
      state: newFilialState.trim(),
      isSede: false,
      dirigenteLocal: newFilialDirigente.trim(),
      tesoureiroLocal: newFilialTesoureiro.trim(),
      statusContaBancaria: newFilialStatusConta,
      contaAtiva: true,
      ativo: newFilialAtivo,
      ...(newFilialCompetenciaAtivacao.trim() ? { competenciaAtivacao: newFilialCompetenciaAtivacao.trim() } : {})
    };
    const updated = [...filiaisData, newFilialObj];
    setFiliaisData(updated);
    onSaveFiliais(updated);
    setNewFilialName('');
    setNewFilialDirigente('');
    setNewFilialTesoureiro('');
    setNewFilialStatusConta('COMPARTILHADA_SEDE');
    setNewFilialAtivo(true);
    setNewFilialCompetenciaAtivacao('');
    setIsAddingFilial(false);
  };

  const handleExecuteActivation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activatingFilial) return;
    setActivationLoading(true);
    setActivationSuccessMsg(null);
    try {
      const caixa = Number(activationCaixaFisico) || 0;
      const banco = Number(activationBancoCustodia) || 0;

      if (!activationEvidenciaTipo.trim()) {
        throw new Error('O tipo de evidência documental é obrigatório.');
      }
      if (!activationEvidenciaRef.trim()) {
        throw new Error('A referência da evidência documental é obrigatória.');
      }
      if (!activationEvidenciaData.trim()) {
        throw new Error('A data da evidência documental é obrigatória.');
      }

      await databaseService.ativarCongregacaoComSaldoTransportado({
        unidadeId: activatingFilial.id,
        competenciaInicio: activationCompetencia.trim(),
        saldoCaixa: caixa,
        saldoBanco: banco,
        evidenciaTipo: activationEvidenciaTipo.trim(),
        evidenciaRef: activationEvidenciaRef.trim(),
        evidenciaData: activationEvidenciaData.trim(),
        evidenciaUrl: activationEvidenciaUrl.trim() || undefined,
        informadoPor: activationCertificadoPor.trim() || 'Presbitério / Tesouraria Geral Sede',
        parecer: activationParecer.trim() || 'Ativação financeira homologada com saldo transportado via ERP AD Brás PB'
      });

      const updated = filiaisData.map(f => {
        if (f.id === activatingFilial.id) {
          return {
            ...f,
            ativo: true,
            competenciaAtivacao: activationCompetencia.trim()
          };
        }
        return f;
      });
      setFiliaisData(updated);
      onSaveFiliais(updated);

      setActivationSuccessMsg(`Congregação ${activatingFilial.name} ativada financeiramente com sucesso para a competência ${activationCompetencia}! Saldo transportado certificado no SSOT.`);
      setTimeout(() => {
        setActivatingFilial(null);
        setActivationSuccessMsg(null);
      }, 5000);
    } catch (err: any) {
      alert(`Erro ao ativar congregação financeiramente: ${err?.message || err}`);
    } finally {
      setActivationLoading(false);
    }
  };

  // Sensitive Action Dialog State
  const [sensitiveDialog, setSensitiveDialog] = useState<{
    isOpen: boolean;
    permission: Permission;
    title: string;
    description?: string;
    actionDetails: SensitiveActionDetails;
    onConfirm: (reason?: string) => Promise<void> | void;
  }>({
    isOpen: false,
    permission: Permission.SETTINGS_SYSTEM,
    title: '',
    actionDetails: { operacao: '' },
    onConfirm: () => {},
  });

  const handleSaveAll = (e: React.FormEvent) => {
    e.preventDefault();

    setSensitiveDialog({
      isOpen: true,
      permission: Permission.SETTINGS_SYSTEM,
      title: 'Alteração de Configurações Institucionais e Bancárias',
      description: 'Você está alterando parâmetros globais do sistema, dados institucionais e cadastros bancários das congregações. Reautentique com sua senha de acesso para autorizar.',
      actionDetails: {
        operacao: 'Alteração de Parâmetros Institucionais e Cadastro Bancário de Congregações',
        beforeData: { razaoSocial: config.razaoSocial, cnpj: config.cnpj, totalFiliais: filiais.length },
        afterData: { razaoSocial: formData.razaoSocial, cnpj: formData.cnpj, totalFiliais: filiaisData.length },
      },
      onConfirm: async () => {
        // 1. Persistência atômica no SSOT Supabase (public.igrejas)
        try {
          await databaseService.saveIgrejas(filiaisData);
        } catch (err: any) {
          console.error('❌ [INSTITUCIONAL] Falha ao persistir em public.igrejas:', err);
          alert(`Atenção: Não foi possível salvar as congregações no banco de dados central (Supabase).\n\nDetalhes: ${err?.message || err}`);
          return;
        }

        // 2. Atualiza estado central e cache local após confirmação remota
        onSaveConfig(formData);
        onSaveFiliais(filiaisData);
        
        // 3. Log de Auditoria SSOT
        try {
          await databaseService.addAuditoriaLog({
            usuario: currentUser?.name || currentUser?.email || 'Administrador',
            role: currentUser?.role || 'ADMIN',
            filialId: currentUser?.filialId || 'SEDE',
            acao: 'ATUALIZACAO_CADASTRO_INSTITUCIONAL_E_BANCARIO',
            motivo: `Atualização de parâmetros institucionais e dados bancários de ${filiaisData.length} congregações no SSOT public.igrejas.`,
            data: new Date().toISOString().split('T')[0],
            hora: new Date().toLocaleTimeString('pt-BR'),
            ip: '127.0.0.1 (Autenticado)'
          });
        } catch (err) {
          console.warn('Falha ao registrar log de auditoria:', err);
        }

        setSavedSuccess(true);
        setTimeout(() => setSavedSuccess(false), 4000);
      },
    });
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Header Banner */}
      <div className="p-6 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl shadow-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 text-indigo-400 text-xs font-bold uppercase tracking-wider mb-1">
            <Building2 className="h-4 w-4" />
            <span>Configurações do ERP & Dados Institucionais</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black">Cadastro Geral da Igreja & Congregações</h1>
          <p className="text-xs text-slate-300 mt-1 max-w-2xl">
            Insira os dados reais da instituição (CNPJ, Razão Social, Endereço da Sede, Telefones, Dirigentes e Congregações). Essas informações alimentam automaticamente os cabeçalhos, balancetes e relatórios oficiais em PDF.
          </p>
        </div>

        <button
          onClick={handleSaveAll}
          className="flex items-center gap-2 bg-emerald-500 hover:bg-emerald-600 active:bg-emerald-700 text-white font-extrabold px-5 py-2.5 rounded-xl shadow-lg transition-all transform hover:scale-[1.02] text-xs shrink-0"
        >
          <Save className="h-4 w-4" />
          <span>Salvar Alterações</span>
        </button>
      </div>

      {/* Success Alert */}
      {savedSuccess && (
        <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 rounded-xl flex items-center gap-3 text-xs font-bold animate-fade-in shadow-sm">
          <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0" />
          <span>Configurações e dados das congregações atualizados com sucesso! As alterações já estão ativas em todo o sistema e relatórios.</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <button
          onClick={() => setActiveTab('geral')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all ${
            activeTab === 'geral'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          <Building className="h-4 w-4" />
          <span>Dados da Sede & Diretoria</span>
        </button>

        <button
          onClick={() => setActiveTab('filiais')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all ${
            activeTab === 'filiais'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          <MapPin className="h-4 w-4" />
          <span>Congregações & Filiais ({statsFiliais.total} cadastradas • {statsFiliais.ativas} ativas, {statsFiliais.reservadas} reservadas)</span>
        </button>
      </div>

      <form onSubmit={handleSaveAll}>
        {/* TAB 1: DADOS DA SEDE */}
        {activeTab === 'geral' && (
          <div className="space-y-6">
            {/* Bloco 1: Identificação Jurídica */}
            <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4 shadow-sm">
              <h2 className="text-sm font-black text-slate-800 dark:text-slate-100 uppercase tracking-wider flex items-center gap-2 border-b pb-2">
                <FileText className="h-4 w-4 text-indigo-500" />
                <span>1. Identificação Jurídica e Institucional</span>
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">Razão Social Oficial *</label>
                  <input
                    type="text"
                    value={formData.razaoSocial}
                    onChange={e => handleChange('razaoSocial', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl font-medium focus:ring-2 focus:ring-indigo-500 outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">Nome Fantasia / Sigla *</label>
                  <input
                    type="text"
                    value={formData.nomeFantasia}
                    onChange={e => handleChange('nomeFantasia', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl font-medium focus:ring-2 focus:ring-indigo-500 outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">Ministério / Denominação</label>
                  <input
                    type="text"
                    value={formData.ministerio}
                    onChange={e => handleChange('ministerio', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl font-medium focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">CNPJ da Sede *</label>
                  <input
                    type="text"
                    value={formData.cnpj}
                    onChange={e => handleChange('cnpj', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl font-mono font-bold focus:ring-2 focus:ring-indigo-500 outline-none"
                    placeholder="00.000.000/0001-00"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">E-mail Institucional Oficial *</label>
                  <input
                    type="email"
                    value={formData.emailInstitucional}
                    onChange={e => handleChange('emailInstitucional', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl font-medium focus:ring-2 focus:ring-indigo-500 outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">Site / Portal Web</label>
                  <input
                    type="text"
                    value={formData.site}
                    onChange={e => handleChange('site', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl font-medium focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Bloco 2: Endereço & Contatos */}
            <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4 shadow-sm">
              <h2 className="text-sm font-black text-slate-800 dark:text-slate-100 uppercase tracking-wider flex items-center gap-2 border-b pb-2">
                <MapPin className="h-4 w-4 text-emerald-500" />
                <span>2. Endereço Oficial e Telefones da Sede</span>
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">Logradouro / Rua / Avenida</label>
                  <input
                    type="text"
                    value={formData.endereco}
                    onChange={e => handleChange('endereco', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl font-medium focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">Número</label>
                  <input
                    type="text"
                    value={formData.numero}
                    onChange={e => handleChange('numero', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl font-medium focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">Bairro</label>
                  <input
                    type="text"
                    value={formData.bairro}
                    onChange={e => handleChange('bairro', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl font-medium focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">CEP</label>
                  <input
                    type="text"
                    value={formData.cep}
                    onChange={e => handleChange('cep', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl font-mono focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">Cidade</label>
                  <input
                    type="text"
                    value={formData.cidade}
                    onChange={e => handleChange('cidade', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl font-medium focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">Estado (UF)</label>
                  <input
                    type="text"
                    value={formData.estado}
                    onChange={e => handleChange('estado', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl font-medium focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">Telefone Sede</label>
                  <input
                    type="text"
                    value={formData.telefone}
                    onChange={e => handleChange('telefone', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl font-medium focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">WhatsApp Sede</label>
                  <input
                    type="text"
                    value={formData.whatsapp}
                    onChange={e => handleChange('whatsapp', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl font-medium focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Bloco 3: Dados Bancários e PIX Oficial */}
            <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4 shadow-sm">
              <h2 className="text-sm font-black text-slate-800 dark:text-slate-100 uppercase tracking-wider flex items-center gap-2 border-b pb-2">
                <Phone className="h-4 w-4 text-blue-500" />
                <span>3. Dados Bancários e Chave PIX Oficial</span>
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">Chave PIX Oficial da Igreja</label>
                  <input
                    type="text"
                    value={formData.chavePix}
                    onChange={e => handleChange('chavePix', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl font-mono focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">Banco Principal</label>
                  <input
                    type="text"
                    value={formData.bancoPrincipal}
                    onChange={e => handleChange('bancoPrincipal', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl font-medium focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">Agência Bancária</label>
                  <input
                    type="text"
                    value={formData.agencia}
                    onChange={e => handleChange('agencia', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl font-mono focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">Conta Corrente / PIX</label>
                  <input
                    type="text"
                    value={formData.conta}
                    onChange={e => handleChange('conta', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl font-mono focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Bloco 4: Dirigentes Gerais e Assinaturas nos Relatórios */}
            <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4 shadow-sm">
              <h2 className="text-sm font-black text-slate-800 dark:text-slate-100 uppercase tracking-wider flex items-center gap-2 border-b pb-2">
                <UserCheck className="h-4 w-4 text-purple-500" />
                <span>4. Diretoria e Assinaturas dos Relatórios Oficiais</span>
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <h3 className="font-extrabold text-indigo-600 dark:text-indigo-400 uppercase text-[10px]">Pastor Presidente</h3>
                  <div>
                    <label className="block font-semibold text-slate-500 mb-0.5">Nome do Presidente</label>
                    <input
                      type="text"
                      value={formData.assinaturasOficiais.presidente.nome}
                      onChange={e => handleNestedChange('assinaturasOficiais', 'presidente', 'nome', e.target.value)}
                      className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-500 mb-0.5">Cargo / Título</label>
                    <input
                      type="text"
                      value={formData.assinaturasOficiais.presidente.cargo}
                      onChange={e => handleNestedChange('assinaturasOficiais', 'presidente', 'cargo', e.target.value)}
                      className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-600 dark:text-slate-300"
                    />
                  </div>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <h3 className="font-extrabold text-emerald-600 dark:text-emerald-400 uppercase text-[10px]">Tesoureiro Titular (Sede)</h3>
                  <div>
                    <label className="block font-semibold text-slate-500 mb-0.5">Nome do Tesoureiro Geral</label>
                    <input
                      type="text"
                      value={formData.assinaturasOficiais.tesoureiro.nome}
                      onChange={e => handleNestedChange('assinaturasOficiais', 'tesoureiro', 'nome', e.target.value)}
                      className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-500 mb-0.5">Cargo / Título</label>
                    <input
                      type="text"
                      value={formData.assinaturasOficiais.tesoureiro.cargo}
                      onChange={e => handleNestedChange('assinaturasOficiais', 'tesoureiro', 'cargo', e.target.value)}
                      className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-600 dark:text-slate-300"
                    />
                  </div>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <h3 className="font-extrabold text-teal-600 dark:text-teal-400 uppercase text-[10px]">2º Tesoureiro (Sede)</h3>
                  <div>
                    <label className="block font-semibold text-slate-500 mb-0.5">Nome do 2º Tesoureiro Geral</label>
                    <input
                      type="text"
                      value={formData.assinaturasOficiais.segundoTesoureiro?.nome || ''}
                      onChange={e => handleNestedChange('assinaturasOficiais', 'segundoTesoureiro', 'nome', e.target.value)}
                      placeholder="Ex: Ir. Marcos Gabriel"
                      className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-500 mb-0.5">Cargo / Título</label>
                    <input
                      type="text"
                      value={formData.assinaturasOficiais.segundoTesoureiro?.cargo || '2º Tesoureiro da Sede'}
                      onChange={e => handleNestedChange('assinaturasOficiais', 'segundoTesoureiro', 'cargo', e.target.value)}
                      className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-600 dark:text-slate-300"
                    />
                  </div>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <h3 className="font-extrabold text-blue-600 dark:text-blue-400 uppercase text-[10px]">Conselho Fiscal</h3>
                  <div>
                    <label className="block font-semibold text-slate-500 mb-0.5">Representante / Comissão</label>
                    <input
                      type="text"
                      value={formData.assinaturasOficiais.conselhoFiscal.nome}
                      onChange={e => handleNestedChange('assinaturasOficiais', 'conselhoFiscal', 'nome', e.target.value)}
                      className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-500 mb-0.5">Cargo / Descrição</label>
                    <input
                      type="text"
                      value={formData.assinaturasOficiais.conselhoFiscal.cargo}
                      onChange={e => handleNestedChange('assinaturasOficiais', 'conselhoFiscal', 'cargo', e.target.value)}
                      className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-600 dark:text-slate-300"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: FILIAIS & CONGREGAÇÕES */}
        {activeTab === 'filiais' && (
          <div className="space-y-6">
            <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4 shadow-sm">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b pb-3">
                <div>
                  <h2 className="text-sm font-black text-slate-800 dark:text-slate-100 uppercase tracking-wider flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-indigo-500" />
                    <span>Cadastro e Edição de Filiais e Congregações ({statsFiliais.total} cadastradas • {statsFiliais.ativas} ativas, {statsFiliais.reservadas} reservadas)</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Atualize os nomes, cidades e dados das congregações. Unidades reservadas ({statsFiliais.reservadas}) permanecem salvas para expansão e não geram obrigações até sua efetiva ativação.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setIsAddingFilial(true)}
                  className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-3 py-2 rounded-xl transition-all"
                >
                  <Plus className="h-4 w-4" />
                  <span>Nova Congregação</span>
                </button>
              </div>

              {/* Modal / Card para adicionar Filial */}
              {isAddingFilial && (
                <div className="p-4 bg-indigo-500/10 border border-indigo-500/30 rounded-xl space-y-3 text-xs animate-fade-in">
                  <h3 className="font-extrabold text-indigo-900 dark:text-indigo-300">Cadastrar Nova Congregação/Filial</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">Nome da Congregação</label>
                      <input
                        type="text"
                        value={newFilialName}
                        onChange={e => setNewFilialName(e.target.value)}
                        placeholder="Ex: AD Brás - Bairro Mangabeira"
                        className="w-full p-2 bg-white dark:bg-slate-950 border rounded-lg font-medium"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">Cidade / UF</label>
                      <div className="grid grid-cols-3 gap-1">
                        <input
                          type="text"
                          value={newFilialCity}
                          onChange={e => setNewFilialCity(e.target.value)}
                          className="col-span-2 p-2 bg-white dark:bg-slate-950 border rounded-lg font-medium"
                          placeholder="Cidade"
                        />
                        <input
                          type="text"
                          value={newFilialState}
                          onChange={e => setNewFilialState(e.target.value)}
                          className="p-2 bg-white dark:bg-slate-950 border rounded-lg font-medium uppercase"
                          placeholder="UF"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">Situação Institucional</label>
                      <select
                        value={newFilialAtivo ? 'ATIVA' : 'RESERVADA'}
                        onChange={e => setNewFilialAtivo(e.target.value === 'ATIVA')}
                        className="w-full p-2 bg-white dark:bg-slate-950 border rounded-lg font-medium"
                      >
                        <option value="ATIVA">Operacional (Ativa no Campo)</option>
                        <option value="RESERVADA">Reservada (Expansão Futura)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">Dirigente da Congregação (Pr. / Ev. / Pb.)</label>
                      <input
                        type="text"
                        value={newFilialDirigente}
                        onChange={e => setNewFilialDirigente(e.target.value)}
                        placeholder="Ex: Pr. João Silva"
                        className="w-full p-2 bg-white dark:bg-slate-950 border rounded-lg font-medium"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">Tesoureiro da Congregação</label>
                      <input
                        type="text"
                        value={newFilialTesoureiro}
                        onChange={e => setNewFilialTesoureiro(e.target.value)}
                        placeholder="Ex: Ana Costa"
                        className="w-full p-2 bg-white dark:bg-slate-950 border rounded-lg font-medium"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">Competência de Ativação (Opcional)</label>
                      <input
                        type="text"
                        value={newFilialCompetenciaAtivacao}
                        onChange={e => setNewFilialCompetenciaAtivacao(e.target.value)}
                        placeholder="Ex: 2026-06"
                        className="w-full p-2 bg-white dark:bg-slate-950 border rounded-lg font-medium"
                      />
                    </div>
                  </div>
                  <div className="flex gap-2 justify-end pt-1">
                    <button
                      type="button"
                      onClick={() => setIsAddingFilial(false)}
                      className="px-3 py-1.5 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg font-bold"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleAddFilial}
                      className="px-3 py-1.5 bg-indigo-600 text-white rounded-lg font-bold hover:bg-indigo-700"
                    >
                      Salvar Congregação
                    </button>
                  </div>
                </div>
              )}

              {/* Lista de Filiais Existentes */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[600px] overflow-y-auto pr-1">
                {filiaisData.map((filial, idx) => {
                  const isBankExpanded = expandedBankFilialId === filial.id;
                  const currentStatus = filial.statusContaBancaria || (filial.isSede ? 'PROPRIA' : 'COMPARTILHADA_SEDE');
                  const isReservada = filial.ativo === false;

                  return (
                    <div
                      key={filial.id}
                      className={`p-4 rounded-xl border text-xs space-y-3 transition-all ${
                        filial.isSede
                          ? 'bg-indigo-500/5 border-indigo-500/30'
                          : isReservada
                          ? 'bg-amber-50/50 dark:bg-amber-950/20 border-dashed border-amber-300 dark:border-amber-700/60'
                          : 'bg-slate-50/60 dark:bg-slate-950/40 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex justify-between items-center border-b pb-2">
                        <div className="flex items-center gap-2">
                          <span className="font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-wider text-[10px]">
                            {filial.id} {filial.isSede && '(Sede Principal)'}
                          </span>
                          {filial.isSede ? (
                            <span className="px-2 py-0.5 bg-indigo-500 text-white text-[9px] font-black rounded-full">SEDE</span>
                          ) : (
                            <span className="px-2 py-0.5 bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-[9px] font-bold rounded-full">FILIAL</span>
                          )}

                          {/* Badge de Situação Institucional (Ativa vs Reservada) */}
                          {isReservada ? (
                            <span className="px-2 py-0.5 bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700 text-[9px] font-extrabold rounded-full flex items-center gap-1">
                              <Clock className="w-2.5 h-2.5" />
                              RESERVADA
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 text-[9px] font-bold rounded-full flex items-center gap-1">
                              <CheckCircle2 className="w-2.5 h-2.5" />
                              ATIVA
                            </span>
                          )}
                        </div>

                        {/* Badge de Situação Bancária */}
                        <div className="flex items-center gap-1.5">
                          {currentStatus === 'PROPRIA' && (
                            <span className="px-2 py-0.5 bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 text-[9px] font-extrabold rounded-md flex items-center gap-1">
                              <Landmark className="w-2.5 h-2.5" />
                              Conta Própria
                            </span>
                          )}
                          {currentStatus === 'COMPARTILHADA_SEDE' && (
                            <span className="px-2 py-0.5 bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-700 text-[9px] font-bold rounded-md flex items-center gap-1">
                              <Shield className="w-2.5 h-2.5" />
                              Banco Local
                            </span>
                          )}
                          {currentStatus === 'NAO_POSSUI' && (
                            <span className="px-2 py-0.5 bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300 dark:border-slate-700 text-[9px] font-bold rounded-md flex items-center gap-1">
                              <Lock className="w-2.5 h-2.5" />
                              100% Física
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div>
                          <label className="block font-bold text-slate-500 text-[10px] mb-0.5">Nome da Congregação</label>
                          <input
                            type="text"
                            value={filial.name}
                            onChange={e => handleFilialChange(idx, 'name', e.target.value)}
                            className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg font-extrabold text-slate-800 dark:text-slate-200"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block font-bold text-slate-500 text-[10px] mb-0.5">Cidade</label>
                            <input
                              type="text"
                              value={filial.city}
                              onChange={e => handleFilialChange(idx, 'city', e.target.value)}
                              className="w-full p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg font-semibold"
                            />
                          </div>
                          <div>
                            <label className="block font-bold text-slate-500 text-[10px] mb-0.5">UF</label>
                            <input
                              type="text"
                              value={filial.state}
                              onChange={e => handleFilialChange(idx, 'state', e.target.value)}
                              className="w-full p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg font-semibold"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                          <div>
                            <label className="block font-bold text-indigo-600 dark:text-indigo-400 text-[10px] mb-0.5">Dirigente da Congregação</label>
                            <input
                              type="text"
                              value={filial.dirigenteLocal || ''}
                              onChange={e => handleFilialChange(idx, 'dirigenteLocal', e.target.value)}
                              placeholder="Ex: Pr. / Ev. / Pb."
                              className="w-full p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg font-semibold text-slate-700 dark:text-slate-300"
                            />
                          </div>
                          <div>
                            <label className="block font-bold text-emerald-600 dark:text-emerald-400 text-[10px] mb-0.5">1º Tesoureiro (Titular)</label>
                            <input
                              type="text"
                              value={filial.tesoureiroLocal || ''}
                              onChange={e => handleFilialChange(idx, 'tesoureiroLocal', e.target.value)}
                              placeholder="Nome do 1º Tesoureiro"
                              className="w-full p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg font-semibold text-slate-700 dark:text-slate-300"
                            />
                          </div>
                          <div>
                            <label className="block font-bold text-teal-600 dark:text-teal-400 text-[10px] mb-0.5">2º Tesoureiro (Suplente)</label>
                            <input
                              type="text"
                              value={filial.segundoTesoureiroLocal || ''}
                              onChange={e => handleFilialChange(idx, 'segundoTesoureiroLocal', e.target.value)}
                              placeholder="Nome do 2º Tesoureiro"
                              className="w-full p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg font-semibold text-slate-700 dark:text-slate-300"
                            />
                          </div>
                        </div>

                        {/* SITUAÇÃO INSTITUCIONAL & ATIVAÇÃO (HML-COR-ATIVACAO-FINANCEIRA-009) */}
                        {!filial.isSede && (
                          <div className="space-y-2 pt-1 border-t border-slate-200 dark:border-slate-800/80">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <div>
                                <label className="block font-bold text-slate-600 dark:text-slate-400 text-[10px] mb-0.5">
                                  Situação Institucional (Ciclo de Vida)
                                </label>
                                <select
                                  value={filial.ativo !== false ? 'ATIVA' : 'RESERVADA'}
                                  onChange={e => handleFilialChange(idx, 'ativo', e.target.value === 'ATIVA')}
                                  className="w-full p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg font-bold text-xs"
                                >
                                  <option value="ATIVA">Operacional (Ativa no Campo)</option>
                                  <option value="RESERVADA">Reservada (Expansão Futura)</option>
                                </select>
                              </div>
                              <div>
                                <label className="block font-bold text-slate-600 dark:text-slate-400 text-[10px] mb-0.5">
                                  Competência de Ativação {filial.ativo === false && '(Prevista)'}
                                </label>
                                <input
                                  type="text"
                                  value={filial.competenciaAtivacao || ''}
                                  onChange={e => handleFilialChange(idx, 'competenciaAtivacao', e.target.value)}
                                  placeholder="Ex: 2026-10"
                                  className="w-full p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg font-semibold text-slate-700 dark:text-slate-300"
                                />
                              </div>
                            </div>

                            <div className="flex items-center justify-between pt-1">
                              <span className="text-[10px] font-medium">
                                {filial.ativo && filial.competenciaAtivacao ? (
                                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">✔ Financeiramente Ativa ({filial.competenciaAtivacao})</span>
                                ) : (
                                  <span className="text-amber-600 dark:text-amber-400 font-bold">⚠ Pendente Ativação Financeira / Abertura</span>
                                )}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setActivatingFilial(filial);
                                  setActivationCompetencia(filial.competenciaAtivacao || '2026-10');
                                  setActivationSaldoTotal(0);
                                  setActivationCaixaFisico(0);
                                  setActivationBancoCustodia(0);
                                  setActivationProtocolo(`CERT-${filial.id}-202610`);
                                }}
                                className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-extrabold text-[10px] flex items-center gap-1 transition-all shadow-sm"
                              >
                                <ShieldCheck className="w-3 h-3" />
                                <span>Ativação Financeira...</span>
                              </button>
                            </div>
                          </div>
                        )}

                        {/* SEÇÃO BANCÁRIA & PIX DA CONGREGAÇÃO (HML-2026-057) */}
                        <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => setExpandedBankFilialId(isBankExpanded ? null : filial.id)}
                            className="w-full flex items-center justify-between p-2 rounded-lg bg-slate-100 dark:bg-slate-900/80 hover:bg-slate-200 dark:hover:bg-slate-800 transition-all font-bold text-[11px] text-slate-700 dark:text-slate-300"
                          >
                            <div className="flex items-center gap-2">
                              <Landmark className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                              <span>Estrutura Bancária & PIX</span>
                            </div>
                            <div className="flex items-center gap-1 text-[10px] text-slate-500">
                              <span>{isBankExpanded ? 'Ocultar Detalhes' : 'Editar Dados Bancários'}</span>
                              {isBankExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                            </div>
                          </button>

                          {/* Bloco Expandido de Configuração Bancária */}
                          {isBankExpanded && (
                            <div className="mt-2.5 p-3 bg-white dark:bg-slate-900 rounded-xl border border-indigo-100 dark:border-indigo-950/60 space-y-3">
                              {/* 1. Status da Conta Bancária */}
                              <div>
                                <label className="block font-bold text-slate-600 dark:text-slate-400 text-[10px] mb-1">
                                  Situação da Conta Bancária da Congregação
                                </label>
                                <select
                                  value={currentStatus}
                                  onChange={e => handleFilialChange(idx, 'statusContaBancaria', e.target.value as StatusContaBancariaFilial)}
                                  className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-bold text-xs text-slate-800 dark:text-slate-200"
                                >
                                  <option value="COMPARTILHADA_SEDE">Conta sob Custódia da Sede (Chave PIX / Depósitos centralizados)</option>
                                  <option value="PROPRIA">Conta Bancária Própria da Congregação (Titularidade e custódia própria)</option>
                                  <option value="NAO_POSSUI">Não possui conta bancária (Operação 100% física / Custódia Sede)</option>
                                </select>
                              </div>

                              {/* 2. Campos quando possui conta ou chave PIX */}
                              {currentStatus !== 'NAO_POSSUI' && (
                                <div className="space-y-2.5 pt-1">
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <div>
                                      <label className="block font-bold text-slate-500 text-[10px] mb-0.5">Instituição Financeira / Banco</label>
                                      <input
                                        type="text"
                                        value={filial.bancoNome || ''}
                                        onChange={e => handleFilialChange(idx, 'bancoNome', e.target.value)}
                                        placeholder="Ex: Banco do Brasil, Bradesco, Nubank..."
                                        className="w-full p-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-semibold text-slate-800 dark:text-slate-200"
                                      />
                                    </div>
                                    <div>
                                      <label className="block font-bold text-slate-500 text-[10px] mb-0.5">Tipo de Conta</label>
                                      <select
                                        value={filial.tipoConta || 'CORRENTE'}
                                        onChange={e => handleFilialChange(idx, 'tipoConta', e.target.value as TipoContaBancaria)}
                                        className="w-full p-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-semibold text-slate-800 dark:text-slate-200"
                                      >
                                        <option value="CORRENTE">Conta Corrente</option>
                                        <option value="POUPANCA">Conta Poupança</option>
                                        <option value="PAGAMENTO">Conta Pagamento / Digital</option>
                                        <option value="OUTRO">Outro Tipo</option>
                                      </select>
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-2 gap-2">
                                    <div>
                                      <label className="block font-bold text-slate-500 text-[10px] mb-0.5">Agência (com dígito)</label>
                                      <input
                                        type="text"
                                        value={filial.agencia || ''}
                                        onChange={e => handleFilialChange(idx, 'agencia', e.target.value)}
                                        placeholder="Ex: 1618-7"
                                        className="w-full p-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono text-slate-800 dark:text-slate-200"
                                      />
                                    </div>
                                    <div>
                                      <label className="block font-bold text-slate-500 text-[10px] mb-0.5">Conta Corrente (com dígito)</label>
                                      <input
                                        type="text"
                                        value={filial.contaCorrente || ''}
                                        onChange={e => handleFilialChange(idx, 'contaCorrente', e.target.value)}
                                        placeholder="Ex: 35420-1"
                                        className="w-full p-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono text-slate-800 dark:text-slate-200"
                                      />
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <div>
                                      <label className="block font-bold text-slate-500 text-[10px] mb-0.5">Chave PIX da Congregação</label>
                                      <input
                                        type="text"
                                        value={filial.chavePix || ''}
                                        onChange={e => handleFilialChange(idx, 'chavePix', e.target.value)}
                                        placeholder="Ex: pix.bela-vista@igreja.org ou CNPJ"
                                        className="w-full p-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono text-slate-800 dark:text-slate-200"
                                      />
                                    </div>
                                    <div>
                                      <label className="block font-bold text-slate-500 text-[10px] mb-0.5">Tipo de Chave PIX</label>
                                      <select
                                        value={filial.tipoChavePix || 'EMAIL'}
                                        onChange={e => handleFilialChange(idx, 'tipoChavePix', e.target.value as TipoChavePix)}
                                        className="w-full p-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-semibold text-slate-800 dark:text-slate-200"
                                      >
                                        <option value="EMAIL">E-mail</option>
                                        <option value="CNPJ">CNPJ</option>
                                        <option value="TELEFONE">Telefone Celular</option>
                                        <option value="ALEATORIA">Chave Aleatória (EVP)</option>
                                        <option value="CPF">CPF</option>
                                        <option value="OUTRO">Outro</option>
                                      </select>
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <div>
                                      <label className="block font-bold text-slate-500 text-[10px] mb-0.5">Titular da Conta (Razão Social / Nome)</label>
                                      <input
                                        type="text"
                                        value={filial.titularConta || ''}
                                        onChange={e => handleFilialChange(idx, 'titularConta', e.target.value)}
                                        placeholder="Ex: AD Brás PB..."
                                        className="w-full p-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-semibold text-slate-800 dark:text-slate-200"
                                      />
                                    </div>
                                    <div>
                                      <label className="block font-bold text-slate-500 text-[10px] mb-0.5">CNPJ / CPF do Titular</label>
                                      <input
                                        type="text"
                                        value={filial.documentoTitular || ''}
                                        onChange={e => handleFilialChange(idx, 'documentoTitular', e.target.value)}
                                        placeholder="Ex: 08.123.456/0001-90"
                                        className="w-full p-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono text-slate-800 dark:text-slate-200"
                                      />
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <div>
                                      <label className="block font-bold text-slate-500 text-[10px] mb-0.5">Data de Ativação da Conta</label>
                                      <input
                                        type="date"
                                        value={filial.dataAtivacao || ''}
                                        onChange={e => handleFilialChange(idx, 'dataAtivacao', e.target.value)}
                                        className="w-full p-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-medium text-slate-800 dark:text-slate-200"
                                      />
                                    </div>
                                    <div className="flex items-center gap-2 pt-4">
                                      <input
                                        type="checkbox"
                                        id={`ativa-${filial.id}`}
                                        checked={filial.contaAtiva !== false}
                                        onChange={e => handleFilialChange(idx, 'contaAtiva', e.target.checked)}
                                        className="rounded text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                                      />
                                      <label htmlFor={`ativa-${filial.id}`} className="font-bold text-slate-700 dark:text-slate-300 text-[11px] cursor-pointer">
                                        Conta Ativa para Arrecadação
                                      </label>
                                    </div>
                                  </div>

                                  <div>
                                    <label className="block font-bold text-slate-500 text-[10px] mb-0.5">Observações Administrativas / Governança</label>
                                    <input
                                      type="text"
                                      value={filial.observacoesBancarias || ''}
                                      onChange={e => handleFilialChange(idx, 'observacoesBancarias', e.target.value)}
                                      placeholder="Anotações internas sobre a conta ou autorização..."
                                      className="w-full p-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-medium text-slate-700 dark:text-slate-300"
                                    />
                                  </div>
                                </div>
                              )}

                              {/* 3. Box de Exibição Segura com Mascaramento (SSOT Preview) */}
                              <div className="p-2.5 rounded-lg bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/60 dark:border-indigo-800/40 text-[10px] space-y-1">
                                <div className="flex items-center gap-1.5 font-bold text-indigo-700 dark:text-indigo-300">
                                  <ShieldCheck className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                                  <span>Exibição Segura na Interface & Relatórios (SSOT)</span>
                                </div>
                                <div className="text-slate-600 dark:text-slate-300 font-mono">
                                  {currentStatus === 'PROPRIA' ? (
                                    <span>
                                      {filial.bancoNome || 'Banco Próprio'} • Ag {filial.agencia || '---'} • CC {mascararConta(filial.contaCorrente) || '---'} • PIX: {mascararChavePix(filial.chavePix) || '---'}
                                    </span>
                                  ) : currentStatus === 'COMPARTILHADA_SEDE' ? (
                                    <span>
                                      Custódia Centralizada na Sede • PIX: {mascararChavePix(filial.chavePix || 'financeiro.adbraspb@igreja.org')}
                                    </span>
                                  ) : (
                                    <span>
                                      Operação 100% Física • Arrecadação centralizada via Tesouraria Sede
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Footer Action Bar */}
        <div className="pt-4 flex justify-end">
          <button
            type="submit"
            className="flex items-center gap-2 bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold px-6 py-3 rounded-xl shadow-lg transition-all text-xs"
          >
            <Save className="h-4 w-4" />
            <span>Salvar Todas as Configurações</span>
          </button>
        </div>
      </form>

      {/* Sensitive Action Security Dialog */}
      <SensitiveActionDialog
        isOpen={sensitiveDialog.isOpen}
        onClose={() => setSensitiveDialog(prev => ({ ...prev, isOpen: false }))}
        permission={sensitiveDialog.permission}
        title={sensitiveDialog.title}
        description={sensitiveDialog.description}
        targetFilialId={currentFilial?.id}
        currentUser={currentUser || null}
        actionDetails={sensitiveDialog.actionDetails}
        onConfirm={sensitiveDialog.onConfirm}
      />

      {/* Modal de Ativação Financeira Transacional (HML-COR-009) */}
      {activatingFilial && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 animate-scale-in text-xs">
            <div className="flex justify-between items-center border-b pb-3">
              <div>
                <span className="text-[10px] font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">Ativação Financeira Transacional</span>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">{activatingFilial.name}</h2>
              </div>
              <button
                onClick={() => setActivatingFilial(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-bold text-sm"
              >
                ✕
              </button>
            </div>

            {activationSuccessMsg ? (
              <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 rounded-xl space-y-2">
                <div className="flex items-center gap-2 font-bold">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                  <span>{activationSuccessMsg}</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  A unidade está operacional e a abertura financeira foi certificada. O convite para o tesoureiro/dirigente pode ser gerado separadamente em <strong>Gestão de Usuários</strong>.
                </p>
              </div>
            ) : (
              <form onSubmit={handleExecuteActivation} className="space-y-4">
                <div className="p-3 bg-indigo-50 dark:bg-indigo-950/40 rounded-xl border border-indigo-200/60 dark:border-indigo-800/40 text-[11px] text-indigo-900 dark:text-indigo-300 space-y-1">
                  <p className="font-bold flex items-center gap-1.5">
                    <Info className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span>Protocolo de Ativação Institucional</span>
                  </p>
                  <p className="text-slate-600 dark:text-slate-400">
                    Esta operação cria atomicamente a abertura financeira certificada e torna a congregação operacional a partir da competência informada, sem misturar com convites de usuários ou dados fictícios.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Competência de Início (YYYY-MM) *</label>
                    <input
                      type="text"
                      value={activationCompetencia}
                      onChange={e => setActivationCompetencia(e.target.value)}
                      placeholder="2026-10"
                      className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border rounded-xl font-mono font-bold"
                      required
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Certificado Por / Responsável *</label>
                    <input
                      type="text"
                      value={activationCertificadoPor}
                      onChange={e => setActivationCertificadoPor(e.target.value)}
                      className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border rounded-xl font-medium"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Caixa Físico Local (R$)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={activationCaixaFisico}
                      onChange={e => setActivationCaixaFisico(parseFloat(e.target.value) || 0)}
                      placeholder="0.00"
                      className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border rounded-xl font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Banco / Custódia Sede (R$)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={activationBancoCustodia}
                      onChange={e => setActivationBancoCustodia(parseFloat(e.target.value) || 0)}
                      placeholder="0.00"
                      className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border rounded-xl font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Tipo de Evidência *</label>
                    <select
                      value={activationEvidenciaTipo}
                      onChange={e => setActivationEvidenciaTipo(e.target.value)}
                      className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border rounded-xl font-medium"
                      required
                    >
                      <option value="EXTRATO_BANCARIO">Extrato Bancário</option>
                      <option value="LIVRO_CAIXA">Livro Caixa Assinado</option>
                      <option value="ATA_TRANSICAO">Ata de Transição</option>
                      <option value="CERTIDAO_TESOURARIA">Certidão Tesouraria Sede</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Ref. Evidência *</label>
                    <input
                      type="text"
                      value={activationEvidenciaRef}
                      onChange={e => setActivationEvidenciaRef(e.target.value)}
                      placeholder="EXTRATO-SETEMBRO-2026"
                      className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border rounded-xl font-mono"
                      required
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Data Evidência *</label>
                    <input
                      type="date"
                      value={activationEvidenciaData}
                      onChange={e => setActivationEvidenciaData(e.target.value)}
                      className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border rounded-xl font-medium"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Parecer de Certificação / Observação Sede</label>
                  <textarea
                    rows={2}
                    value={activationParecer}
                    onChange={e => setActivationParecer(e.target.value)}
                    placeholder="Parecer formal da Sede sobre o saldo inicial..."
                    className="w-full p-2 bg-slate-50 dark:bg-slate-950 border rounded-xl font-medium text-xs"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t">
                  <button
                    type="button"
                    onClick={() => setActivatingFilial(null)}
                    className="px-4 py-2 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl font-bold"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={activationLoading}
                    className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-extrabold flex items-center gap-2 shadow-md disabled:opacity-50"
                  >
                    {activationLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                    <span>Confirmar Ativação Financeira</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
