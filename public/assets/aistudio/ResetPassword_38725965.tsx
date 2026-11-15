import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ShieldCheck, Lock, Check, Loader2, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { getLogoUrl } from '../config/institucional';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { databaseService } from '../lib/databaseService';
import { AuditoriaLog } from '../types';

interface ResetPasswordProps {
  onSuccess: () => void;
  onCancel: () => void;
}

export default function ResetPassword({ onSuccess, onCancel }: ResetPasswordProps) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!password || !confirmPassword) {
      setErrorMsg('Por favor, preencha todos os campos.');
      setLoading(false);
      return;
    }

    if (password !== confirmPassword) {
      setErrorMsg('As senhas digitadas não coincidem.');
      setLoading(false);
      return;
    }

    // Enforce Strong Password Policy (Min 8 characters, at least 1 letter and 1 number)
    const passwordRegex = /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d!@#$%^&*()_+={}\[\]|\\:;"'<>,.?/-]{8,}$/;
    if (!passwordRegex.test(password)) {
      setErrorMsg('Política de Senha Forte Exigida: Mínimo de 8 caracteres, contendo pelo menos uma letra e um número para a segurança da igreja.');
      setLoading(false);
      return;
    }

    try {
      if (isSupabaseConfigured) {
        const { error } = await supabase.auth.updateUser({
          password: password
        });

        if (error) throw error;

        // Sign out to clean up session
        await supabase.auth.signOut();
      } else {
        // Mock mode recovery
        const simulatedResetEmail = localStorage.getItem('st_simulated_reset_email') || 'usuario-teste@igreja.org';
        
        // Find user in localStorage if registered there
        const localUsersRaw = localStorage.getItem('st_local_registered_users');
        if (localUsersRaw) {
          const localUsers = JSON.parse(localUsersRaw);
          const userIdx = localUsers.findIndex((u: any) => u.email.toLowerCase() === simulatedResetEmail.toLowerCase());
          if (userIdx !== -1) {
            localUsers[userIdx].password = password;
            localStorage.setItem('st_local_registered_users', JSON.stringify(localUsers));
          }
        }
      }

      // Add audit log
      const simulatedEmail = localStorage.getItem('st_simulated_reset_email') || 'usuario@igreja.org';
      const now = new Date();
      const newLog: Omit<AuditoriaLog, 'id'> = {
        usuario: `Recuperação de Senha (${simulatedEmail})`,
        role: 'TESOUREIRO',
        data: now.toISOString().split('T')[0],
        hora: now.toLocaleTimeString('pt-BR'),
        ip: '127.0.0.1',
        acao: `Senha redefinida com sucesso utilizando fluxo de recuperação do Supabase.`
      };
      await databaseService.addAuditoriaLog(newLog);

      setSuccessMsg('Sua senha foi redefinida com sucesso! Você será redirecionado para a tela de login em instantes.');
      
      // Clear simulation markers
      localStorage.removeItem('st_simulated_reset_email');

      setTimeout(() => {
        onSuccess();
      }, 3000);

    } catch (err: any) {
      console.error('Erro ao redefinir senha:', err);
      setErrorMsg(err.message || 'Ocorreu um erro ao redefinir a senha de acesso.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-4" id="reset-password-screen-root">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl overflow-hidden p-8 space-y-6"
      >
        {/* Logo and title */}
        <div className="text-center space-y-2 flex flex-col items-center">
          <img 
            src={getLogoUrl()} 
            alt="AD Brás Paraíba Logo" 
            className="h-20 w-20 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 object-contain"
            referrerPolicy="no-referrer"
          />
          <h1 className="text-xl font-black tracking-tight text-slate-900 dark:text-slate-100 font-sans mt-2">
            Definir Nova Senha
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Digite sua nova credencial forte para restabelecer o acesso ao ERP.
          </p>
        </div>

        {/* Message alerts */}
        {errorMsg && (
          <div className="p-3.5 bg-red-500/10 border border-red-500/20 text-red-700 dark:text-red-400 text-xs rounded-2xl flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-xs rounded-2xl flex items-start gap-2.5">
            <Check className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block">Nova Senha</label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 dark:text-slate-500">
                <Lock className="h-4 w-4" />
              </span>
              <input
                type={showPassword ? "text" : "password"}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-10 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition text-slate-800 dark:text-slate-100"
                id="reset-password-input"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block">Confirmar Nova Senha</label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 dark:text-slate-500">
                <Lock className="h-4 w-4" />
              </span>
              <input
                type={showPassword ? "text" : "password"}
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full pl-10 pr-10 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition text-slate-800 dark:text-slate-100"
                id="reset-confirm-password-input"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-4 rounded-xl text-sm shadow-md transition-all flex items-center justify-center gap-2"
            id="reset-submit-button"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              'Confirmar Nova Senha'
            )}
          </button>
          
          <button
            type="button"
            onClick={onCancel}
            className="w-full py-2.5 text-xs text-slate-500 dark:text-slate-400 hover:underline"
            id="reset-cancel-button"
          >
            Voltar para o Login
          </button>
        </form>
      </motion.div>
    </div>
  );
}
