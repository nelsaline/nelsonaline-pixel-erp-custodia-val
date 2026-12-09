import React, { useState, useMemo } from 'react';
import { 
  Building2, Save, MapPin, Phone, Mail, FileText, CheckCircle2, RefreshCw, Trash2, 
  AlertTriangle, UserCheck, ShieldCheck, Plus, Building, Landmark, CreditCard, 
  Key, Shield, ChevronDown, ChevronUp, Eye, Check, AlertCircle, Info, Lock, Clock, Calendar
} from 'lucide-react';
import { CONFIG_INSTITUCIONAL, ConfiguracaoInstitucional } from '../config/institucional';
import { Filial, User, StatusContaBancariaFilial, TipoContaBancaria, TipoChavePix } from '../types';
import SensitiveActionDialog from './security/SensitiveActionDialog';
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

  const [isAddingFilial, setIsAddingFilial] = useState(false);
  const [newFilialName, setNewFilialName] = useState('');
  const [newFilialCity, setNewFilialCity] = useState('João Pessoa');
  const [newFilialState, setNewFilialState] = useState('PB');
  const [newFilialDirigente, setNewFilialDirigente] = useState('');
  const [newFilialTesoureiro, setNewFilialTesoureiro] = useState('');
  const [newFilialStatusConta, setNewFilialStatusConta] = useState<StatusContaBancariaFilial>('COMPARTILHADA_SEDE');
  const [newFilialAtivo, setNewFilialAtivo] = useState(true);
  const [newFilialCompetenciaAtivacao, setNewFilialCompetenciaAtivacao] = useState('');

  const [feedback, setFeedback] = useState<{ tipo: 'ok' | 'err'; texto: string } | null>(null);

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
      ativa: newFilialAtivo,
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
    setFeedback({ tipo: 'ok', texto: 'Nova congregação adicionada com sucesso.' });
  };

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
    setFeedback(null);

    setSensitiveDialog({
      isOpen: true,
      permission: Permission.SETTINGS_SYSTEM,
      title: 'Alteração de Configurações Institucionais',
      description: 'Alteração de parâmetros globais do sistema. Reautentique para confirmar.',
      actionDetails: {
        operacao: 'Atualização de Configurações Institucionais e Congregações',
        beforeData: { razaoSocial: config.razaoSocial, totalFiliais: filiais.length },
        afterData: { razaoSocial: formData.razaoSocial, totalFiliais: filiaisData.length },
      },
      onConfirm: async () => {
        try {
          await databaseService.saveIgrejas(filiaisData);
        } catch (err: any) {
          setFeedback({ tipo: 'err', texto: `Erro ao salvar no banco de dados: ${err?.message || err}` });
          return;
        }

        onSaveConfig(formData);
        onSaveFiliais(filiaisData);

        try {
          await databaseService.addAuditoriaLog({
            usuario: currentUser?.name || 'Administrador',
            role: currentUser?.role || 'ADMIN',
            filialId: currentUser?.filialId || 'SEDE',
            acao: 'ATUALIZACAO_CADASTRO_INSTITUCIONAL',
            data: new Date().toISOString().split('T')[0],
            hora: new Date().toLocaleTimeString('pt-BR'),
            ip: '127.0.0.1'
          });
        } catch (err) {
          console.warn('Falha ao adicionar log de auditoria', err);
        }

        setSavedSuccess(true);
        setFeedback({ tipo: 'ok', texto: 'Configurações salvas com sucesso!' });
        setTimeout(() => setSavedSuccess(false), 4000);
      },
    });
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      <div className="p-6 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl shadow-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 text-indigo-400 text-xs font-bold uppercase tracking-wider mb-1">
            <Building2 className="h-4 w-4" />
            <span>Configurações do ERP & Dados Institucionais</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black">Cadastro Geral da Igreja & Congregações</h1>
          <p className="text-xs text-slate-300 mt-1 max-w-2xl">
            Insira os dados reais da instituição (CNPJ, Razão Social, Endereço, Dirigentes e Congregações).
          </p>
        </div>

        <button
          onClick={handleSaveAll}
          className="flex items-center gap-2 bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold px-5 py-2.5 rounded-xl shadow-lg transition text-xs shrink-0 cursor-pointer"
        >
          <Save className="h-4 w-4" />
          <span>Salvar Alterações</span>
        </button>
      </div>

      {feedback && (
        <div className={`p-4 rounded-xl flex items-center gap-3 text-xs font-bold shadow-sm ${
          feedback.tipo === 'ok' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'
        }`}>
          {feedback.tipo === 'ok' ? <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0" /> : <AlertTriangle className="h-5 w-5 text-rose-500 shrink-0" />}
          <span>{feedback.texto}</span>
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <button
          onClick={() => setActiveTab('geral')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all ${
            activeTab === 'geral' ? 'bg-indigo-600 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          <Building className="h-4 w-4" />
          <span>Dados da Sede & Diretoria</span>
        </button>

        <button
          onClick={() => setActiveTab('filiais')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all ${
            activeTab === 'filiais' ? 'bg-indigo-600 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          <MapPin className="h-4 w-4" />
          <span>Congregações & Filiais ({statsFiliais.total})</span>
        </button>
      </div>

      <form onSubmit={handleSaveAll}>
        {activeTab === 'geral' && (
          <div className="space-y-6">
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
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border rounded-xl"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">Nome Fantasia / Sigla *</label>
                  <input
                    type="text"
                    value={formData.nomeFantasia}
                    onChange={e => handleChange('nomeFantasia', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border rounded-xl"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">CNPJ da Sede *</label>
                  <input
                    type="text"
                    value={formData.cnpj}
                    onChange={e => handleChange('cnpj', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border rounded-xl font-mono"
                    required
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'filiais' && (
          <div className="space-y-6">
            <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4 shadow-sm">
              <div className="flex justify-between items-center border-b pb-3">
                <h2 className="text-sm font-black text-slate-800 dark:text-slate-100 uppercase tracking-wider">
                  Congregações e Filiais ({statsFiliais.total})
                </h2>
                <button
                  type="button"
                  onClick={() => setIsAddingFilial(true)}
                  className="flex items-center gap-1 bg-indigo-600 text-white text-xs font-bold px-3 py-2 rounded-xl cursor-pointer"
                >
                  <Plus className="h-4 w-4" /> Nova Congregação
                </button>
              </div>

              {isAddingFilial && (
                <div className="p-4 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 rounded-xl space-y-3 text-xs">
                  <h3 className="font-extrabold text-indigo-900 dark:text-indigo-300">Cadastrar Nova Congregação</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      placeholder="Nome da Congregação"
                      value={newFilialName}
                      onChange={e => setNewFilialName(e.target.value)}
                      className="p-2 bg-white dark:bg-slate-900 border rounded-lg"
                    />
                    <input
                      type="text"
                      placeholder="Dirigente Local"
                      value={newFilialDirigente}
                      onChange={e => setNewFilialDirigente(e.target.value)}
                      className="p-2 bg-white dark:bg-slate-900 border rounded-lg"
                    />
                    <input
                      type="text"
                      placeholder="Tesoureiro Local"
                      value={newFilialTesoureiro}
                      onChange={e => setNewFilialTesoureiro(e.target.value)}
                      className="p-2 bg-white dark:bg-slate-900 border rounded-lg"
                    />
                  </div>
                  <div className="flex gap-2 justify-end">
                    <button type="button" onClick={() => setIsAddingFilial(false)} className="px-3 py-1 bg-slate-200 rounded-lg font-bold">Cancelar</button>
                    <button type="button" onClick={handleAddFilial} className="px-3 py-1 bg-indigo-600 text-white rounded-lg font-bold">Salvar</button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filiaisData.map((f, idx) => (
                  <div key={f.id} className="p-4 rounded-xl border bg-slate-50 dark:bg-slate-950/40 space-y-2 text-xs">
                    <div className="flex justify-between items-center font-bold">
                      <span>{f.id} — {f.name}</span>
                      <span className="text-[10px] px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-full">{f.ativo !== false ? 'Ativa' : 'Reservada'}</span>
                    </div>
                    <div className="text-[11px] text-slate-500">Dirigente: {f.dirigenteLocal || '-'} | Tesoureiro: {f.tesoureiroLocal || '-'}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </form>

      <SensitiveActionDialog
        isOpen={sensitiveDialog.isOpen}
        onClose={() => setSensitiveDialog(prev => ({ ...prev, isOpen: false }))}
        onConfirm={sensitiveDialog.onConfirm}
        title={sensitiveDialog.title}
        description={sensitiveDialog.description}
        permission={sensitiveDialog.permission}
        currentUser={currentUser}
        actionDetails={sensitiveDialog.actionDetails}
      />
    </div>
  );
}
