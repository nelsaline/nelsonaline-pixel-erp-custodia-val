import React, { useState, useMemo } from 'react';
import { Filial, User, Receita, FechamentoCulto } from '../types';
import { isReceitaAtivaParaCalculo } from '../utils/financeiroSegregado';
import { X, CheckCircle2, Church, Coins } from 'lucide-react';

interface ModalFechamentoCultoProps {
  isOpen: boolean;
  onClose: () => void;
  currentFilial: Filial;
  currentUser: User;
  receitas: Receita[];
  fechamentos: FechamentoCulto[];
  competencia: string;
  onSalvarFechamento: (params: {
    data: string;
    identificacaoCulto: string;
    valorDinheiro: number;
    valorPix: number;
    observacoes?: string;
    comprovanteFile?: File;
    receitasExistentesIds?: string[];
  }) => Promise<void>;
}

export default function ModalFechamentoCulto({
  isOpen,
  onClose,
  currentFilial,
  receitas,
  fechamentos,
  competencia,
  onSalvarFechamento
}: ModalFechamentoCultoProps) {
  const hoje = new Date().toISOString().split('T')[0];
  const [data, setData] = useState(hoje.startsWith(competencia) ? hoje : `${competencia}-15`);
  const [identificacaoCulto, setIdentificacaoCulto] = useState('Culto de Domingo à Noite');
  const [valorDinheiro, setValorDinheiro] = useState(0);
  const [valorPix, setValorPix] = useState(0);
  const [observacoes, setObservacoes] = useState('');
  const [comprovanteFile, setComprovanteFile] = useState<File | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fechamentosDoMes = useMemo(
    () => fechamentos.filter(f => f.filialId === currentFilial.id && (f.data || '').startsWith(competencia)),
    [fechamentos, currentFilial.id, competencia]
  );

  const receitasDoDia = useMemo(
    () =>
      receitas.filter(
        r => r.filialId === currentFilial.id && r.data === data && isReceitaAtivaParaCalculo(r)
      ),
    [receitas, currentFilial.id, data]
  );

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (valorDinheiro < 0 || valorPix < 0 || (valorDinheiro === 0 && valorPix === 0 && receitasDoDia.length === 0)) {
      setError('Informe valores válidos em Dinheiro e/ou PIX para registrar a apuração.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSalvarFechamento({
        data,
        identificacaoCulto,
        valorDinheiro,
        valorPix,
        observacoes: observacoes.trim() || undefined,
        comprovanteFile,
        receitasExistentesIds: receitasDoDia.map(r => r.id)
      });
      setValorDinheiro(0);
      setValorPix(0);
      setObservacoes('');
      setComprovanteFile(undefined);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Erro ao registrar fechamento de culto.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Church className="h-5 w-5 text-amber-400" />
            <div>
              <h3 className="text-sm font-black">Apuração e Fechamento de Culto</h3>
              <p className="text-[11px] text-slate-300">{currentFilial.name} • Competência {competencia}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white p-1">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 text-xs">
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Data do Culto</label>
                <input
                  type="date"
                  value={data}
                  onChange={e => setData(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  required
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Identificação do Culto</label>
                <select
                  value={identificacaoCulto}
                  onChange={e => setIdentificacaoCulto(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="Culto de Domingo à Noite">Culto de Domingo à Noite</option>
                  <option value="Escola Bíblica Dominical (EBD)">Escola Bíblica Dominical (EBD)</option>
                  <option value="Culto de Ensino">Culto de Ensino</option>
                  <option value="Culto da Vitória / Campanha">Culto da Vitória / Campanha</option>
                  <option value="Culto de Missões">Culto de Missões</option>
                  <option value="Círculo de Oração / Santa Ceia">Círculo de Oração / Santa Ceia</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Dinheiro em Espécie (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={valorDinheiro}
                  onChange={e => setValorDinheiro(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">PIX / Conta Bancária (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={valorPix}
                  onChange={e => setValorPix(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Ata / Observações da Comissão</label>
              <input
                type="text"
                value={observacoes}
                onChange={e => setObservacoes(e.target.value)}
                placeholder="Ex: Conferido por 2 diáconos após o culto"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Relatório / Envelope Assinado (Opcional)</label>
              <input
                type="file"
                accept="image/*,.pdf"
                onChange={e => setComprovanteFile(e.target.files?.[0])}
                className="w-full text-[11px] text-slate-500"
              />
            </div>

            {error && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium">
                {error}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl font-bold text-slate-600 hover:bg-slate-100">
                Fechar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold flex items-center gap-1.5"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {saving ? 'Registrando...' : `Confirmar Apuração (R$ ${(valorDinheiro + valorPix).toLocaleString('pt-BR', { minimumFractionDigits: 2 })})`}
              </button>
            </div>
          </form>

          {fechamentosDoMes.length > 0 && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Coins className="h-3.5 w-3.5 text-amber-500" />
                Cultos Conferidos no Mês ({fechamentosDoMes.length})
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {fechamentosDoMes.map(f => (
                  <div key={f.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 flex justify-between items-center">
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">{f.identificacaoCulto || f.culto}</div>
                      <div className="text-[10px] text-slate-500">{f.data} • Por {f.fechadoPorNome || f.responsavel}</div>
                    </div>
                    <div className="text-right font-black text-emerald-600">
                      R$ {Number(f.valorTotal ?? f.total ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
