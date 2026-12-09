import React, { useState, useEffect } from 'react';
import { 
  Building2, ShieldCheck, Plus, Search, Filter, Printer, QrCode, 
  MapPin, User as UserIcon, Calendar, CheckCircle2, AlertTriangle, X, 
  Paperclip, Camera, UploadCloud, Edit3, Trash2, Box
} from 'lucide-react';
import { User, Filial, Patrimonio, AuditoriaLog, EstadoConservacaoBem, PatrimonioSituacao } from '../types';
import { databaseService } from '../lib/databaseService';
import { can, Permission } from '../lib/permissions';
import { SYSTEM_CONFIG } from '../config/institucional';
import PatrimonioInventario from './PatrimonioInventario';

interface PatrimonioListProps {
  patrimonios?: Patrimonio[];
  isLoading?: boolean;
  onAddPatrimonio?: (newPat: any, fotoFile?: File) => Promise<Patrimonio>;
  onUpdatePatrimonio?: (id: string, updates: Partial<Patrimonio>) => Promise<void>;
  onDeletePatrimonio?: (id: string) => Promise<void>;
  currentUser: User;
  currentFilial: Filial;
  addAuditLog: (desc: string) => void;
  auditoriaLogs?: AuditoriaLog[];
  portalMode?: string;
}

export default function PatrimonioList({
  patrimonios: propPatrimonios,
  onAddPatrimonio,
  onUpdatePatrimonio,
  currentUser,
  currentFilial,
  addAuditLog,
}: PatrimonioListProps) {
  const [patrimonios, setPatrimonios] = useState<Patrimonio[]>(() => propPatrimonios || []);
  const [activeSubTab, setActiveSubTab] = useState<'bens' | 'inventario'>('bens');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategoria, setSelectedCategoria] = useState('all');
  const [selectedSituacao, setSelectedSituacao] = useState('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingItem, setEditingItem] = useState<Patrimonio | null>(null);
  const [viewingItem, setViewingItem] = useState<Patrimonio | null>(null);
  const [feedback, setFeedback] = useState<{ tipo: 'ok' | 'err'; texto: string } | null>(null);

  const [formData, setFormData] = useState({
    descricao: '',
    categoria: 'Móveis & Utensílios',
    filialId: currentFilial.id,
    departamento: 'Templo Principal',
    situacao: 'Ativo' as PatrimonioSituacao,
    estadoConservacao: 'Bom' as EstadoConservacaoBem,
    dataAquisicao: new Date().toISOString().split('T')[0],
    valorAquisicao: '0.00',
    numeroSerie: '',
    fornecedor: '',
    predio: '',
    sala: '',
    armario: '',
    prateleira: '',
    responsavel: currentFilial.tesoureiroLocal || '',
    responsavelCargo: 'Tesoureiro Local',
    responsavelTelefone: '',
    dataEntrega: new Date().toISOString().split('T')[0],
    observacoes: ''
  });

  const loadPatrimonios = async () => {
    if (Array.isArray(propPatrimonios)) {
      setPatrimonios(
        currentFilial.id === 'SEDE'
          ? propPatrimonios
          : propPatrimonios.filter(p => p.filialId === currentFilial.id)
      );
      return;
    }
    const list = await databaseService.getPatrimonios();
    if (currentFilial.id === 'SEDE') {
      setPatrimonios(list);
    } else {
      setPatrimonios(list.filter(p => p.filialId === currentFilial.id));
    }
  };

  useEffect(() => {
    loadPatrimonios();
  }, [currentFilial.id, propPatrimonios]);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const codigo = `PAT-${currentFilial.id}-${Math.floor(1000 + Math.random() * 9000)}`;
      const novo: Patrimonio = {
        id: `pat_${Date.now()}`,
        codigoPatrimonial: codigo,
        tombamento: codigo,
        nome: formData.descricao.trim(),
        descricao: formData.descricao.trim(),
        categoria: formData.categoria,
        filialId: formData.filialId,
        departamento: formData.departamento,
        situacao: formData.situacao,
        estadoConservacao: formData.estadoConservacao,
        dataAquisicao: formData.dataAquisicao,
        valorAquisicao: Number(formData.valorAquisicao) || 0,
        valor: Number(formData.valorAquisicao) || 0,
        numeroSerie: formData.numeroSerie,
        fornecedor: formData.fornecedor,
        localizacao: `${formData.predio} / ${formData.sala}`.trim(),
        responsavel: formData.responsavel,
        observacoes: formData.observacoes,
        criadoEm: new Date().toISOString()
      };

      if (onAddPatrimonio) {
        await onAddPatrimonio(novo);
      } else {
        await databaseService.addPatrimonio(novo, undefined, currentUser);
      }
      addAuditLog(`Cadastrou bem patrimonial ${codigo} — ${novo.nome} na unidade ${currentFilial.name}.`);
      setShowAddForm(false);
      await loadPatrimonios();
      setFeedback({ tipo: 'ok', texto: `Bem ${codigo} cadastrado com sucesso!` });
    } catch (err: any) {
      setFeedback({ tipo: 'err', texto: err?.message || 'Erro ao cadastrar patrimônio.' });
    }
  };

  const handleBaixa = async (item: Patrimonio) => {
    if (!can(currentUser, Permission.GERIR_PATRIMONIO, currentFilial.id)) {
      setFeedback({ tipo: 'err', texto: 'Acesso Negado: Seu perfil não possui permissão para baixar bens patrimoniais.' });
      return;
    }
    if (onUpdatePatrimonio) {
      await onUpdatePatrimonio(item.id, { situacao: 'Baixado' });
    } else {
      await databaseService.baixarPatrimonio(item.id, currentUser);
    }
    addAuditLog(`Efetuou baixa patrimonial do bem ${item.codigoPatrimonial} (${item.descricao}).`);
    await loadPatrimonios();
    setFeedback({ tipo: 'ok', texto: `Bem ${item.codigoPatrimonial} baixado com sucesso.` });
  };

  const filteredPatrimonios = patrimonios.filter(p => {
    const matchesSearch = 
      p.nome.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (p.codigoPatrimonial && p.codigoPatrimonial.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (p.numeroSerie && p.numeroSerie.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesCat = selectedCategoria === 'all' || p.categoria === selectedCategoria;
    const matchesSit = selectedSituacao === 'all' || p.situacao === selectedSituacao;
    return matchesSearch && matchesCat && matchesSit;
  });

  const totalValor = patrimonios.reduce((sum, p) => sum + (p.valorAquisicao || p.valor || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Box className="h-6 w-6 text-indigo-600" />
            Controle Patrimonial & Tombamento Institucional
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Gestão de bens móveis, equipamentos, inventário anual e termos de responsabilidade em {currentFilial.name}
          </p>
        </div>

        {can(currentUser, Permission.GERIR_PATRIMONIO, currentFilial.id) && (
          <button
            onClick={() => setShowAddForm(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-4 py-2.5 text-xs transition shadow-md cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Cadastrar Novo Bem
          </button>
        )}
      </div>

      {feedback && (
        <div className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center gap-2 ${
          feedback.tipo === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'
        }`}>
          {feedback.tipo === 'ok' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertTriangle className="h-4 w-4 shrink-0" />}
          <span>{feedback.texto}</span>
        </div>
      )}

      {/* Sub-abas */}
      <div className="flex gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <button
          onClick={() => setActiveSubTab('bens')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition ${
            activeSubTab === 'bens' ? 'bg-indigo-600 text-white shadow' : 'bg-slate-100 dark:bg-slate-800 text-slate-600'
          }`}
        >
          Bens Patrimoniais ({patrimonios.length})
        </button>
        <button
          onClick={() => setActiveSubTab('inventario')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition ${
            activeSubTab === 'inventario' ? 'bg-indigo-600 text-white shadow' : 'bg-slate-100 dark:bg-slate-800 text-slate-600'
          }`}
        >
          Inventário Anual & Conferência
        </button>
      </div>

      {activeSubTab === 'inventario' ? (
        <PatrimonioInventario
          currentUser={currentUser}
          currentFilial={currentFilial}
          getFilialName={(id) => id}
          patrimonios={patrimonios}
          addAuditLog={addAuditLog}
        />
      ) : (
        <div className="space-y-6">
          {/* KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border shadow-sm flex items-center gap-3">
              <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl"><Box className="h-5 w-5" /></div>
              <div>
                <p className="text-[10px] uppercase font-bold text-slate-400">Total de Bens</p>
                <h3 className="text-base font-black text-slate-900 dark:text-white">{patrimonios.length}</h3>
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border shadow-sm flex items-center gap-3">
              <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl"><Building2 className="h-5 w-5" /></div>
              <div>
                <p className="text-[10px] uppercase font-bold text-slate-400">Valor Total Estimado</p>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  {totalValor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                </h3>
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border shadow-sm flex items-center gap-3">
              <div className="p-3 bg-blue-50 text-blue-600 rounded-xl"><ShieldCheck className="h-5 w-5" /></div>
              <div>
                <p className="text-[10px] uppercase font-bold text-slate-400">Titularidade</p>
                <h3 className="text-xs font-black text-blue-600">Igreja Sede (Central)</h3>
              </div>
            </div>
          </div>

          {/* Cadastro modal */}
          {showAddForm && (
            <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto">
              <form onSubmit={handleAddSubmit} className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-2xl w-full space-y-4 shadow-2xl border my-8">
                <div className="flex justify-between items-center border-b pb-3">
                  <h3 className="text-sm font-black uppercase">Cadastrar Novo Bem Patrimonial</h3>
                  <button type="button" onClick={() => setShowAddForm(false)} className="text-slate-400 hover:text-slate-600">
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="sm:col-span-2 space-y-1">
                    <label className="font-bold text-slate-600">Descrição do Bem *</label>
                    <input
                      type="text"
                      required
                      value={formData.descricao}
                      onChange={e => setFormData({ ...formData, descricao: e.target.value })}
                      placeholder="Ex: Projetor Epson 5000 Lumens"
                      className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border rounded-xl"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-600">Categoria</label>
                    <select
                      value={formData.categoria}
                      onChange={e => setFormData({ ...formData, categoria: e.target.value })}
                      className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border rounded-xl font-bold"
                    >
                      <option value="Móveis & Utensílios">Móveis & Utensílios</option>
                      <option value="Equipamentos de Som & Imagem">Equipamentos de Som & Imagem</option>
                      <option value="Informática & Tecnologia">Informática & Tecnologia</option>
                      <option value="Instrumentos Musicais">Instrumentos Musicais</option>
                      <option value="Imóveis / Edificações">Imóveis / Edificações</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-600">Valor de Aquisição (R$)</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={formData.valorAquisicao}
                      onChange={e => setFormData({ ...formData, valorAquisicao: e.target.value })}
                      className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border rounded-xl"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setShowAddForm(false)} className="px-4 py-2 text-xs font-semibold rounded-xl border">Cancelar</button>
                  <button type="submit" className="px-5 py-2 text-xs font-bold bg-indigo-600 text-white rounded-xl">Salvar Patrimônio</button>
                </div>
              </form>
            </div>
          )}

          {/* Tabela de Bens */}
          <div className="bg-white dark:bg-slate-900 border rounded-2xl shadow-sm overflow-hidden">
            <div className="p-4 border-b flex justify-between items-center">
              <h3 className="font-bold text-xs uppercase text-slate-700 dark:text-slate-300">Inventário de Bens</h3>
              <span className="text-xs text-slate-400">{filteredPatrimonios.length} itens</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-950 text-slate-500 text-[10px] font-bold uppercase border-b">
                    <th className="p-4">Código</th>
                    <th className="p-4">Descrição</th>
                    <th className="p-4">Categoria</th>
                    <th className="p-4">Valor</th>
                    <th className="p-4">Situação</th>
                    <th className="p-4">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredPatrimonios.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-400">Nenhum bem patrimonial cadastrado.</td>
                    </tr>
                  ) : (
                    filteredPatrimonios.map(p => (
                      <tr key={p.id} className="hover:bg-slate-50/50">
                        <td className="p-4 font-mono font-bold text-indigo-600">{p.codigoPatrimonial}</td>
                        <td className="p-4 font-semibold text-slate-900 dark:text-white">{p.nome}</td>
                        <td className="p-4 text-slate-600">{p.categoria}</td>
                        <td className="p-4 font-bold">{(p.valorAquisicao || p.valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</td>
                        <td className="p-4">
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">{p.situacao}</span>
                        </td>
                        <td className="p-4">
                          {p.situacao !== 'Baixado' && can(currentUser, Permission.GERIR_PATRIMONIO, currentFilial.id) && (
                            <button onClick={() => handleBaixa(p)} className="px-3 py-1 bg-red-100 text-red-700 font-bold rounded-lg text-[10px]">
                              Baixar
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
