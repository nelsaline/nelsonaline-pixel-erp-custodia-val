import React from 'react';
import { ResultadoProjecaoIA } from '../../types/aiPreditiva';
import { X, Sparkles, CheckCircle2, AlertTriangle } from 'lucide-react';

interface ModalTendenciasDirigenteProps {
  isOpen: boolean;
  onClose: () => void;
  projecao: ResultadoProjecaoIA | null;
  filialNome: string;
}

export const ModalTendenciasDirigente: React.FC<ModalTendenciasDirigenteProps> = ({
  isOpen,
  onClose,
  projecao,
  filialNome
}) => {
  if (!isOpen || !projecao) return null;

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 bg-gradient-to-r from-indigo-900 to-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-amber-400" />
            <div>
              <h3 className="text-sm font-black">Projeção Preditiva & Tendências</h3>
              <p className="text-[11px] text-indigo-200">{filialNome}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-slate-300 hover:text-white p-1">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-xs max-h-[80vh] overflow-y-auto">
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1">
            <div className="font-black text-slate-900 dark:text-white">{projecao.tituloStatus}</div>
            <p className="text-slate-600 dark:text-slate-300">{projecao.resumoExecutivo}</p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <div className="text-[10px] text-slate-500 font-bold">Média Receitas</div>
              <div className="font-black text-slate-900 dark:text-white">
                R$ {projecao.mediaHistoricaReceitas.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <div className="text-[10px] text-slate-500 font-bold">Média Despesas</div>
              <div className="font-black text-slate-900 dark:text-white">
                R$ {projecao.mediaHistoricaDespesas.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
              <div className="text-[10px] text-emerald-700 font-bold">Receita Esperada</div>
              <div className="font-black text-emerald-900 dark:text-emerald-200">
                R$ {projecao.projecaoReceitasMes.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900">
              <div className="text-[10px] text-indigo-700 font-bold">Saldo Fim do Mês</div>
              <div className="font-black text-indigo-900 dark:text-indigo-200">
                R$ {projecao.saldoProjetadoFimMes.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </div>
            </div>
          </div>

          {projecao.insights.length > 0 && (
            <div className="space-y-2">
              <div className="font-black text-slate-800 dark:text-slate-200 uppercase text-[10px] tracking-wider">
                Alertas e Recomendações
              </div>
              {projecao.insights.map(ins => (
                <div
                  key={ins.id}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/40 flex items-start gap-2.5"
                >
                  {ins.severidade === 'ALTA' ? (
                    <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">{ins.titulo}</div>
                    <p className="text-slate-600 dark:text-slate-300 mt-0.5">{ins.descricao}</p>
                    {ins.acaoSugerida && (
                      <p className="text-indigo-600 dark:text-indigo-400 font-semibold mt-1">
                        Sugestão: {ins.acaoSugerida}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 font-bold bg-slate-900 dark:bg-slate-700 text-white rounded-xl"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ModalTendenciasDirigente;
