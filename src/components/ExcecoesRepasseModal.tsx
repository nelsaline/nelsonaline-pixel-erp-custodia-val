import React, { useState, useEffect } from 'react';
import { User, Filial, ExcecaoRepasse } from '../types';
import { databaseService } from '../lib/databaseService';
import { isSedeTreasuryUser } from '../lib/permissions';
import { X, ShieldAlert, Plus, Trash2, CheckCircle2 } from 'lucide-react';

interface ExcecoesRepasseModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User;
  filiais: Filial[];
  onExcecoesAtualizadas?: () => void;
}

export default function ExcecoesRepasseModal({
  isOpen,
  onClose,
  currentUser,
  filiais,
  onExcecoesAtualizadas
}: ExcecoesRepasseModalProps) {
  const [excecoes, setExcecoes] = useState<ExcecaoRepasse[]>([]);
  const [filialId, setFilialId] = useState('');
  const [mesReferencia, setMesReferencia] = useState(new Date().toISOString().slice(0, 7));
  const [aliquota, setAliquota] = useState(0);
  const [documentoRef, setDocumentoRef] = useState('');
  const [motivo, setMotivo] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const canAuthorize = isSedeTreasuryUser(currentUser);
  const filiaisElegiveis = filiais.filter(f => f.id !== 'SEDE' && !f.isSede);

  const load = async () => {
    const list = await databaseService.getExcecoesRepasse();
    setExcecoes(list);
  };

  useEffect(() => {
    if (isOpen) {
      load();
      if (!filialId && filiaisElegiveis.length > 0) {
        setFilialId(filiaisElegiveis[0].id);
      }
      setError(null);
      setSuccess(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!canAuthorize) {
      setError('Apenas a Tesouraria/Presidência da Sede pode autorizar isenções ou exceções de repasse.');
      return;
    }
    setSaving(true);
    try {
      await databaseService.saveExcecaoRepasse(
        {
          filialId,
          igrejaId: filialId,
          mesReferencia,
          aliquotaExcepcional: Number(aliquota),
          percentualEspecial: Number(aliquota),
          isento: Number(aliquota) === 0,
          documentoRef: documentoRef.trim(),
          atoAutorizativo: documentoRef.trim(),
          motivo: motivo.trim(),
          motivoExcepcional: motivo.trim()
        },
        currentUser
      );
      setDocumentoRef('');
      setMotivo('');
      setSuccess('Exceção de repasse homologada com assinatura da Sede.');
      await load();
      onExcecoesAtualizadas?.();
    } catch (err: any) {
      setError(err?.message || 'Erro ao registrar exceção.');
    } finally {
      setSaving(false);
    }
  };

  const handleRevoke = async (id: string) => {
    setError(null);
    try {
      await databaseService.revogarExcecaoRepasse(id, currentUser);
      await load();
      onExcecoesAtualizadas?.();
    } catch (err: any) {
      setError(err?.message || 'Falha ao revogar exceção.');
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-amber-400" />
            <div>
              <h3 className="text-sm font-black">Exceções e Isenções de Repasse Institucional</h3>
              <p className="text-[11px] text-slate-300">
                Regra rígida: somente Tesouraria/Presidência da Sede com Ato Documental
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white p-1">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 text-xs">
          {canAuthorize && (
            <form onSubmit={handleSave} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="font-bold text-slate-800 dark:text-slate-100">Nova Autorização Excepcional</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={filialId}
                  onChange={e => setFilialId(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                >
                  {filiaisElegiveis.map(f => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
                <input
                  type="month"
                  value={mesReferencia}
                  onChange={e => setMesReferencia(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                  required
                />
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={aliquota}
                  onChange={e => setAliquota(Number(e.target.value))}
                  placeholder="Alíquota (%)"
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                  required
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={documentoRef}
                  onChange={e => setDocumentoRef(e.target.value)}
                  placeholder="Ato Autorizativo / Ata (ex.: ATA-SEDE-2026-09) *"
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                  required
                />
                <input
                  type="text"
                  value={motivo}
                  onChange={e => setMotivo(e.target.value)}
                  placeholder="Motivo formal da isenção/exceção *"
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                  required
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold flex items-center gap-1.5"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {saving ? 'Homologando...' : 'Autorizar Exceção'}
                </button>
              </div>
            </form>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
              {error}
            </div>
          )}
          {success && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4" /> {success}
            </div>
          )}

          <div className="space-y-2">
            <div className="font-bold text-slate-700 dark:text-slate-300">Exceções Registradas</div>
            {excecoes.length === 0 ? (
              <p className="text-slate-400 py-4 text-center">Nenhuma exceção registrada.</p>
            ) : (
              excecoes.map(ex => (
                <div
                  key={ex.id}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      {ex.filialId} • {ex.mesReferencia || `${ex.competenciaInicio || ''}..${ex.competenciaFim || ''}`} • Alíquota:{' '}
                      {ex.aliquotaExcepcional ?? ex.percentualEspecial ?? (ex.isento ? 0 : 30)}%
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Doc: {ex.documentoRef || ex.atoAutorizativo} • Autorizado por {ex.autorizadoPor} ({ex.status || 'AUTORIZADA'})
                    </div>
                  </div>
                  {canAuthorize && ex.status !== 'REVOGADA' && (
                    <button
                      type="button"
                      onClick={() => handleRevoke(ex.id)}
                      className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                      title="Revogar exceção"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
