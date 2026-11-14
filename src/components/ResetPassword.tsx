import React, { useState } from 'react';
import { Mail, Lock, ArrowLeft, CheckCircle2 } from 'lucide-react';

interface ResetPasswordProps {
  onSuccess: () => void;
  onCancel: () => void;
}

export default function ResetPassword({ onSuccess, onCancel }: ResetPasswordProps) {
  const [email, setEmail] = useState('');
  const [enviado, setEnviado] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setEnviado(true);
    setTimeout(() => {
      onSuccess();
    }, 2000);
  };

  return (
    <div className="min-h-screen bg-[#f3f4f6] dark:bg-slate-950 flex flex-col justify-center items-center p-4 py-8 antialiased">
      <div className="max-w-[460px] w-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-8 sm:p-10 shadow-xl space-y-6 text-center">
        
        <div className="flex justify-center">
          <img 
            src="/logo_adbras.png" 
            alt="AD Brás Paraíba Sede" 
            className="w-16 h-16 rounded-2xl shadow-md object-cover border border-amber-500/20"
          />
        </div>

        <div className="space-y-1">
          <h2 className="text-xl font-black text-slate-900 dark:text-white">Recuperação de Acesso</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Informe seu e-mail cadastrado na Tesouraria para receber as instruções de redefinição de senha.
          </p>
        </div>

        {enviado ? (
          <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs space-y-2">
            <CheckCircle2 className="h-6 w-6 text-emerald-600 mx-auto" />
            <p className="font-bold">Solicitação enviada com sucesso!</p>
            <p>Verifique sua caixa de entrada para prosseguir com a redefinição.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 text-left">
            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                E-mail Institucional
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input 
                  type="email"
                  required
                  placeholder="Digite seu e-mail cadastrado"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-10 pr-4 py-3 text-xs text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button 
                type="button" 
                onClick={onCancel} 
                className="flex-1 py-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 cursor-pointer"
              >
                Voltar
              </button>
              <button 
                type="submit" 
                className="flex-1 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider shadow-md shadow-emerald-600/20 cursor-pointer"
              >
                Enviar Link
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
