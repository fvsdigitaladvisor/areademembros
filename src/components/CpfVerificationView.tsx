/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { ShieldAlert, KeyRound, ArrowLeft, RefreshCw, AlertTriangle } from 'lucide-react';
import { User } from '../types';

interface CpfVerificationViewProps {
  user: User;
  onVerificationSuccess: (updatedUser: User) => void;
  onLogout: () => void;
}

export default function CpfVerificationView({ user, onVerificationSuccess, onLogout }: CpfVerificationViewProps) {
  const [cpfValue, setCpfValue] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attemptsLeft, setAttemptsLeft] = useState<number>(5 - user.cpf_attempts);
  const [lockoutTimeLeft, setLockoutTimeLeft] = useState<number | null>(null);

  // Monitor and handle locked states
  useEffect(() => {
    if (user.cpf_locked_until) {
      const checkLockout = () => {
        const remaining = user.cpf_locked_until! - Date.now();
        if (remaining > 0) {
          setLockoutTimeLeft(Math.ceil(remaining / 1000));
        } else {
          setLockoutTimeLeft(null);
          setAttemptsLeft(5);
        }
      };

      checkLockout();
      const interval = setInterval(checkLockout, 1000);
      return () => clearInterval(interval);
    }
  }, [user]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawVal = e.target.value.replace(/\D/g, '');
    if (rawVal.length > 11) return;

    // Apply standard CPF mask: 000.000.000-00
    let masked = rawVal;
    if (rawVal.length > 9) {
      masked = `${rawVal.substring(0, 3)}.${rawVal.substring(3, 6)}.${rawVal.substring(6, 9)}-${rawVal.substring(9, 11)}`;
    } else if (rawVal.length > 6) {
      masked = `${rawVal.substring(0, 3)}.${rawVal.substring(3, 6)}.${rawVal.substring(6)}`;
    } else if (rawVal.length > 3) {
      masked = `${rawVal.substring(0, 3)}.${rawVal.substring(3)}`;
    }

    setCpfValue(masked);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || lockoutTimeLeft) return;

    const cleanCpf = cpfValue.replace(/\D/g, '');
    if (cleanCpf.length !== 11) {
      setError('Por favor, digite o CPF completo composto por 11 dígitos.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/auth/verify-cpf', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ cpf: cleanCpf }),
      });

      const data = await response.json();

      if (!response.ok) {
        // Decrement attempts or handle brute-force locking
        if (response.status === 429 || response.status === 423) {
          // Locked
          setLockoutTimeLeft(900); // 15 mins default fallback
          setAttemptsLeft(0);
          setError(data.error);
        } else {
          setAttemptsLeft((prev) => Math.max(0, prev - 1));
          setError(data.error || 'O CPF digitado não confere com o cadastro dessa conta.');
        }
        setLoading(false);
        return;
      }

      // Success
      setLoading(false);
      onVerificationSuccess(data.user);
    } catch (err: any) {
      setError('Falha na comunicação com o servidor de licenças.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#15171B] flex flex-col items-center justify-center p-4 font-sans relative overflow-hidden">
      {/* Glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[350px] h-[350px] bg-red-600/5 rounded-full filter blur-[100px] pointer-events-none z-0" />

      <div className="w-full max-w-md bg-[#22252A] rounded-xl border border-gray-800 p-8 shadow-2xl z-10 transition-all fade-in">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-12 h-12 bg-red-950/50 border border-red-500/20 rounded-lg flex items-center justify-center mb-4">
            <KeyRound className="w-6 h-6 text-[#FF3B30]" />
          </div>
          <h2 className="text-2xl font-bold font-display text-white">Verificação de Chave de Acesso</h2>
          <p className="text-gray-400 text-xs mt-1">Segundo Fator de Licença de Membro FVS</p>
        </div>

        {/* Informative Help Card */}
        <div className="bg-gray-900/60 rounded-lg border border-gray-800/80 p-4 mb-6 leading-relaxed">
          <h4 className="text-xs font-bold uppercase tracking-wider text-gray-300 font-mono mb-2">
            Por que pedimos esta validação?
          </h4>
          <p className="text-gray-400 text-xs text-justify">
            Para garantir que sua conta não seja compartilhada indevidamente, validamos seu login contra o{' '}
            <strong>CPF cadastrado na compra</strong> do seu produto digital. Esta ação vincula seu e-mail de forma
            imediata e duradoura ao seu usuário fiscal.
          </p>
          <div className="mt-3 bg-gray-950/60 p-2 rounded text-[11px] text-gray-400 font-mono flex items-center justify-between">
            <span>E-mail autenticado:</span>
            <span className="text-white font-semibold truncate max-w-[200px]">{user.email}</span>
          </div>
        </div>

        {lockoutTimeLeft ? (
          /* Lockout Screen */
          <div className="space-y-4 text-center">
            <div className="p-4 bg-red-950/20 border border-red-500/30 rounded-lg">
              <AlertTriangle className="w-8 h-8 text-[#FF3B30] mx-auto mb-2 animate-pulse" />
              <h3 className="text-red-300 font-bold text-sm">Acesso Bloqueado Temporariamente</h3>
              <p className="text-xs text-gray-450 mt-2 leading-relaxed">
                Você excedeu o número máximo de 5 tentativas de verificação indevidas de CPF. Por motivos de segurança,
                esta conta foi bloqueada.
              </p>
            </div>

            <div className="p-3 bg-gray-950 border border-gray-800 rounded-lg">
              <span className="text-xs text-gray-450 block mb-1">Tente novamente em</span>
              <span className="font-mono text-xl text-white font-extrabold">
                {Math.floor(lockoutTimeLeft / 60)}m {lockoutTimeLeft % 60}s
              </span>
            </div>

            <p className="text-[11px] text-gray-500">
              Caso tenha esquecido seus dados ou queira suporte, entre em contato direto com a equipe FVS Advisor.
            </p>
          </div>
        ) : (
          /* CPF Input Screen */
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="p-3.5 bg-red-950/20 border border-red-500/30 rounded-lg text-red-300 text-xs flex gap-2">
                <ShieldAlert className="w-5 h-5 text-red-500 flex-shrink-0" />
                <span className="leading-relaxed">{error}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="cpf-field" className="text-xs uppercase tracking-widest font-mono text-gray-400 block">
                Insira o seu CPF
              </label>
              <div className="relative">
                <input
                  id="cpf-field"
                  type="text"
                  value={cpfValue}
                  onChange={handleInputChange}
                  placeholder="000.000.000-00"
                  disabled={loading}
                  className="w-full h-12 bg-gray-950/80 border border-gray-800 rounded-lg px-4 text-white text-lg tracking-widest font-mono focus:outline-none focus:border-[#E2241A] transition-colors placeholder-gray-700"
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-gray-450 font-mono px-1">
              <span>Máximo 5 tentativas:</span>
              <span className={attemptsLeft <= 2 ? 'text-red-400 font-bold' : 'text-gray-400'}>
                {attemptsLeft} restantes
              </span>
            </div>

            <button
              type="submit"
              disabled={loading || cpfValue.replace(/\D/g, '').length !== 11}
              className="w-full h-12 bg-[#E2241A] hover:bg-[#ff3024] cursor-pointer text-white font-bold rounded-lg font-display flex items-center justify-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed uppercase shadow-lg"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Validando Chave...</span>
                </>
              ) : (
                <span>Confirmar e Registrar</span>
              )}
            </button>
          </form>
        )}

        {/* Back control */}
        <div className="mt-8 pt-4 border-t border-gray-900 flex justify-between text-xs text-gray-500 font-mono">
          <button
            onClick={onLogout}
            className="flex items-center gap-1 hover:text-[#FF3B30] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Login
          </button>
          <span>FVS Adv</span>
        </div>
      </div>
    </div>
  );
}
