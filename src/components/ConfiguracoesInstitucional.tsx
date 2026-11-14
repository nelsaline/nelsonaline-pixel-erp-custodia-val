import React from 'react';
import { ConfiguracaoInstitucional } from '../config/institucional';
import { Filial, User } from '../types';
import { Settings } from 'lucide-react';

interface ConfiguracoesInstitucionalProps {
  config: ConfiguracaoInstitucional;
  onSaveConfig: (c: ConfiguracaoInstitucional) => void;
  filiais: Filial[];
  onSaveFiliais: (f: Filial[]) => void;
  currentUser: User;
  currentFilial: Filial;
}

export default function ConfiguracoesInstitucional({ config }: ConfiguracoesInstitucionalProps) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Settings className="h-6 w-6 text-slate-500" />
            Configurações Institucionais da Convenção
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Parâmetros gerais, razão social, CNPJ e sedes regionais
          </p>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div>
          <span className="text-xs font-bold text-slate-400 uppercase">Instituição</span>
          <h3 className="text-sm font-black text-slate-900 dark:text-white mt-0.5">{config.nomeFantasia}</h3>
          <p className="text-xs text-slate-500 mt-1">{config.razaoSocial}</p>
        </div>
      </div>
    </div>
  );
}
