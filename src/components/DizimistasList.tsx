import React, { useState } from 'react';
import { Dizimista, User, Filial, Receita } from '../types';
import { Users, Plus } from 'lucide-react';
import { can, Permission } from '../lib/permissions';

interface DizimistasListProps {
  dizimistas: Dizimista[];
  isLoading: boolean;
  onAddDizimista: (diz: any) => Promise<any>;
  receitas: Receita[];
  onAddReceita: (rec: any) => Promise<void>;
  currentUser: User;
  currentFilial: Filial;
  portalMode: string;
  filiais: Filial[];
}

export default function DizimistasList({
  dizimistas,
  onAddDizimista,
  currentUser,
  currentFilial
}: DizimistasListProps) {
  const [novoNome, setNovoNome] = useState('');
  const [novoTel, setNovoTel] = useState('');
  const podeCadastrarDizimista = can(currentUser, Permission.LANCAR_RECEITA);

  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!novoNome) return;
    await onAddDizimista({
      nomeCompleto: novoNome,
      telefone: novoTel,
      filialId: currentFilial.id
    });
    setNovoNome('');
    setNovoTel('');
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="h-6 w-6 text-indigo-500" />
            Controle de Dizimistas & Membros
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Cadastro e histórico de contribuições fiéis
          </p>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        {podeCadastrarDizimista && (
          <form onSubmit={handleSalvar} className="flex flex-col sm:flex-row gap-3">
            <input 
              type="text"
              placeholder="Nome Completo do Membro"
              value={novoNome}
              onChange={(e) => setNovoNome(e.target.value)}
              required
              className="flex-1 text-xs p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
            <input 
              type="text"
              placeholder="Telefone / WhatsApp"
              value={novoTel}
              onChange={(e) => setNovoTel(e.target.value)}
              className="w-full sm:w-48 text-xs p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              className="px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-md shadow-blue-500/20"
            >
              <Plus className="h-4 w-4" /> Cadastrar
            </button>
          </form>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 pt-2">
          {dizimistas.map(d => (
            <div key={d.id} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-850 border border-slate-200/80 dark:border-slate-800">
              <h4 className="text-xs font-bold text-slate-900 dark:text-white">{d.nomeCompleto}</h4>
              <span className="text-[10px] text-slate-400 block mt-0.5">{d.telefone || 'Sem telefone'}</span>
              <span className="text-[10px] font-bold text-blue-500 mt-2 block">{d.filialId}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
