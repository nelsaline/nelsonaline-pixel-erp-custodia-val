import React, { useState, useEffect } from 'react';
import { User, Filial, Patrimonio, InventarioAnual } from '../types';
import { databaseService } from '../lib/databaseService';
import { ClipboardCheck, Plus, CheckCircle2 } from 'lucide-react';

interface PatrimonioInventarioProps {
  currentUser: User;
  currentFilial: Filial;
  getFilialName: (id: string) => string;
  patrimonios: Patrimonio[];
  addAuditLog: (desc: string) => void;
}

export default function PatrimonioInventario({
  currentUser,
  currentFilial,
  getFilialName,
  patrimonios,
  addAuditLog
}: PatrimonioInventarioProps) {
  const [inventarios, setInventarios] = useState<InventarioAnual[]>([]);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const list = await databaseService.getInventarios();
    setInventarios(list.filter(i => currentFilial.id === 'SEDE' || i.filialId === currentFilial.id));
  };

  useEffect(() => {
    load();
  }, [currentFilial.id]);

  const bensUnidade = patrimonios.filter(
    p => currentFilial.id === 'SEDE' || p.filialId === currentFilial.id
  );

  const handleIniciarInventario = async () => {
    setSaving(true);
    try {
      const anoAtual = new Date().getFullYear();
      const novo: InventarioAnual = {
        id: `inv_${currentFilial.id}_${anoAtual}`,
        ano: anoAtual,
        filialId: currentFilial.id,
        status: 'Conferido',
        dataInicio: new Date().toISOString().split('T')[0],
        dataConclusao: new Date().toISOString().split('T')[0],
        responsavel: currentUser.name,
        totalBens: bensUnidade.length,
        bensConferidos: bensUnidade.length,
        divergencias: 0
      };
      await databaseService.updateInventario(novo);
      addAuditLog(`Registrou conferência de Inventário Patrimonial ${anoAtual} em ${getFilialName(currentFilial.id)}.`);
      await load();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="h-5 w-5 text-blue-600" />
          <div>
            <h4 className="font-black text-slate-900 dark:text-white text-sm">
              Inventário Anual Patrimonial — {getFilialName(currentFilial.id)}
            </h4>
            <p className="text-[11px] text-slate-500">
              {bensUnidade.length} bem(ns) sob responsabilidade patrimonial da unidade
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleIniciarInventario}
          disabled={saving}
          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center gap-1.5"
        >
          <Plus className="h-3.5 w-3.5" />
          {saving ? 'Registrando...' : 'Registrar Conferência Anual'}
        </button>
      </div>

      {inventarios.length === 0 ? (
        <div className="p-6 text-center text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-2xl">
          Nenhum inventário anual concluído ainda para esta unidade.
        </div>
      ) : (
        <div className="space-y-2">
          {inventarios.map(inv => (
            <div key={inv.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <div>
                <div className="font-bold text-slate-900 dark:text-white">Exercício {inv.ano} • {getFilialName(inv.filialId)}</div>
                <div className="text-[11px] text-slate-500">Responsável: {inv.responsavel} • Bens conferidos: {inv.bensConferidos}/{inv.totalBens}</div>
              </div>
              <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3" /> {inv.status}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
