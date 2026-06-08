/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Shield, Sparkles, LogIn, Lock, HelpCircle, CheckCircle } from 'lucide-react';

interface LoginViewProps {
  onLoginSuccess: (verified: boolean) => void;
  onRefreshUser: () => void;
}

export default function LoginView({ onLoginSuccess, onRefreshUser }: LoginViewProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [oauthConfig, setOauthConfig] = useState<{ configured: boolean; url?: string; message?: string } | null>(null);
  const [selectedDemoEmail, setSelectedDemoEmail] = useState('celoolarnosol@gmail.com');
  const [showDemoHelp, setShowDemoHelp] = useState(false);

  // Fetch OAuth Status on Mount
  useEffect(() => {
    fetch('/api/auth/url')
      .then((res) => res.json())
      .then((data) => {
        setOauthConfig(data);
      })
      .catch((err) => {
        console.error('Failed to load Google OAuth state:', err);
      });
  }, []);

  // Listen for Google popup completion messages
  useEffect(() => {
    const handleGoogleMessage = (event: MessageEvent) => {
      // Allow relative or preview origin
      const origin = event.origin;
      if (!origin.endsWith('.run.app') && !origin.includes('localhost') && !origin.includes('127.0.0.1')) {
        return;
      }

      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        const payload = event.data.payload || {};
        onLoginSuccess(payload.cpf_verified === 1);
      }
    };

    window.addEventListener('message', handleGoogleMessage);
    return () => window.removeEventListener('message', handleGoogleMessage);
  }, [onLoginSuccess]);

  // Handle Google popup initiation
  const handleGoogleLogin = async () => {
    if (!oauthConfig || !oauthConfig.configured || !oauthConfig.url) {
      setError('OAuth não configurado ou indisponível.');
      return;
    }

    setLoading(true);
    setError(null);

    const width = 600;
    const height = 700;
    const left = window.screenX + (window.outerWidth - width) / 2;
    const top = window.screenY + (window.outerHeight - height) / 2;

    const popup = window.open(
      oauthConfig.url,
      'google_oauth_popup',
      `width=${width},height=${height},top=${top},left=${left},scrollbars=yes,resizable=yes`
    );

    if (!popup) {
      setLoading(false);
      setError('O navegador bloqueou o popup de login. Por favor, libere popups para o Advisor.');
      return;
    }

    // Monitor popup close to reset loading state
    const timer = setInterval(() => {
      if (popup.closed) {
        clearInterval(timer);
        setLoading(false);
        onRefreshUser();
      }
    }, 1000);
  };

  // Handle instant demo bypass login
  const handleDemoLogin = async (emailToUse?: string) => {
    setLoading(true);
    setError(null);
    const email = emailToUse || selectedDemoEmail;

    try {
      const response = await fetch('/api/auth/demo-login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Falha ao efetuar login de teste.');
      }

      // Safe delay for smooth animation transition
      setTimeout(() => {
        onLoginSuccess(data.user.cpf_verified === 1);
        setLoading(false);
      }, 600);
    } catch (err: any) {
      setError(err.message);
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#15171B] flex flex-col items-center justify-center p-4 relative overflow-hidden font-sans">
      {/* Decorative ambient blurred backgrounds */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[400px] h-[400px] bg-red-600/10 rounded-full filter blur-[120px] pointer-events-none z-0" />
      <div className="absolute bottom-10 right-10 w-[200px] h-[200px] bg-red-900/10 rounded-full filter blur-[80px] pointer-events-none z-0" />

      <div className="w-full max-w-md bg-[#22252A] rounded-xl border border-gray-800 p-8 shadow-2xl z-10 transition-all fade-in">
        {/* Brand Header */}
        <div className="flex flex-col items-center mb-8 text-center">
          <div className="w-14 h-14 bg-[#E2241A] rounded-lg flex items-center justify-center shadow-[0_0_20px_rgba(226,36,26,0.3)] mb-4">
            <Shield className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl font-bold tracking-wider font-display text-white">
            FVS <span className="text-[#E2241A] font-extrabold text-shadow-glow">DIGITAL ADVISOR</span>
          </h1>
          <p className="text-xs text-gray-400 mt-2 uppercase tracking-widest font-mono">
            Consultoria & Marketing com IA
          </p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-950/40 border border-red-500/50 rounded-lg text-red-300 text-sm flex items-start gap-2">
            <span className="font-bold">Erro:</span>
            <span>{error}</span>
          </div>
        )}

        {/* Real Google Authenticator Button */}
        <div className="space-y-4">
          {oauthConfig?.configured ? (
            <button
              onClick={handleGoogleLogin}
              disabled={loading}
              className="w-full h-12 bg-white hover:bg-gray-100 text-gray-900 font-semibold rounded-lg flex items-center justify-center gap-3 transition-colors shadow-lg cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v3.92h6.61a5.66 5.66 0 0 1-2.45 3.71v3.08h3.95c2.31-2.13 3.63-5.26 3.63-8.64Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.97-1.08 7.96-2.91l-3.95-3.08c-1.1.74-2.5 1.18-4.01 1.18-3.09 0-5.71-2.09-6.64-4.89H1.32v3.18A12.02 12.02 0 0 0 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.36 14.3A7.16 7.16 0 0 1 5 12c0-.8.14-1.59.36-2.3V6.52H1.32A11.99 11.99 0 0 0 0 12c0 2.24.61 4.34 1.68 6.18l3.68-1.88Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.43-3.43A11.94 11.94 0 0 0 12 0C7.31 0 3.28 2.71 1.32 6.52l4.04 3.18C6.29 6.84 8.91 4.75 12 4.75Z"
                />
              </svg>
              <span>{loading ? 'Conectando...' : 'Entrar com o Google'}</span>
            </button>
          ) : (
            <div className="p-4 bg-gray-900/60 border border-gray-800 rounded-lg text-center">
              <p className="text-sm text-gray-400 mb-2">Google OAuth não configurado.</p>
              <p className="text-xs text-gray-500">
                Adicione <code className="bg-black px-1.5 py-0.5 rounded text-red-400">GOOGLE_CLIENT_ID</code> e{' '}
                <code className="bg-black px-1.5 py-0.5 rounded text-red-400">GOOGLE_CLIENT_SECRET</code> aos Secrets do
                AI Studio para o login oficial do Google.
              </p>
            </div>
          )}

          {/* DEMO / DEVELOPMENT ENVIRONMENT BYPASS SECTION */}
          <div className="relative my-8 text-center flex items-center justify-center">
            <span className="w-full border-t border-gray-800"></span>
            <span className="absolute px-3 bg-[#22252A] text-xs uppercase tracking-wider font-mono text-gray-500">
              Modo Teste / Avaliação
            </span>
          </div>

          <p className="text-xs text-gray-400 text-center mb-4 leading-relaxed">
            Selecione uma conta de teste cadastrada para simular as regras de acesso, onboarding fiscal e painel administrativo:
          </p>

          <div className="space-y-3 mb-4">
            <button
              onClick={() => handleDemoLogin('diegoalves.digitaladvisor@gmail.com')}
              className="w-full py-2.5 px-3 bg-gradient-to-r from-red-650 to-red-750 hover:brightness-110 active:brightness-95 border border-red-500/30 text-white rounded-lg flex items-center justify-between transition-all shadow-md group cursor-pointer"
            >
              <div className="flex items-center gap-2.5 text-left">
                <Sparkles className="w-4 h-4 text-[#FF3B30] group-hover:animate-bounce" />
                <div>
                  <div className="text-xs font-bold font-display">Diego Alves (Admin Principal)</div>
                  <div className="text-[10px] text-gray-300">diegoalves.digitaladvisor@gmail.com</div>
                </div>
              </div>
              <span className="text-[10px] bg-black/40 px-2 py-0.5 rounded text-red-400 font-mono">Admin</span>
            </button>

            <button
              onClick={() => handleDemoLogin('celoolarnosol@gmail.com')}
              className="w-full py-2.5 px-3 bg-gray-800 hover:bg-gray-700 active:bg-gray-800 border border-gray-700 text-white rounded-lg flex items-center justify-between transition-all cursor-pointer"
            >
              <div className="flex items-center gap-2.5 text-left">
                <CheckCircle className="w-4 h-4 text-gray-400" />
                <div>
                  <div className="text-xs font-bold font-display">Marcelo Oliveira (Admin)</div>
                  <div className="text-[10px] text-gray-400">celoolarnosol@gmail.com</div>
                </div>
              </div>
              <span className="text-[10px] bg-black/40 px-2 py-0.5 rounded text-gray-400 font-mono">Admin</span>
            </button>

            <button
              onClick={() => handleDemoLogin('membro@fvs.com.br')}
              className="w-full py-2.5 px-3 bg-gray-800/50 hover:bg-gray-800 border border-gray-800 text-white rounded-lg flex items-center justify-between transition-all cursor-pointer"
            >
              <div className="flex items-center gap-2.5 text-left">
                <LogIn className="w-4 h-4 text-emerald-400" />
                <div>
                  <div className="text-xs font-bold font-display">Tiago Souza (Aluno Premium)</div>
                  <div className="text-[10px] text-gray-400">membro@fvs.com.br</div>
                </div>
              </div>
              <span className="text-[10px] bg-black/40 px-2 py-0.5 rounded text-gray-450 font-mono">Aluno</span>
            </button>
          </div>

          {/* Quick Info Box */}
          <div className="bg-gray-900/60 rounded-lg p-4 border border-gray-800 text-xs">
            <button
              onClick={() => setShowDemoHelp(!showDemoHelp)}
              className="flex items-center justify-between w-full text-gray-400 hover:text-white"
            >
              <span className="flex items-center gap-1.5 font-semibold text-gray-300">
                <HelpCircle className="w-3.5 h-3.5 text-[#E2241A]" /> Como testar a validação do CPF?
              </span>
              <span>{showDemoHelp ? 'Recolher' : 'Expandir'}</span>
            </button>

            {showDemoHelp && (
              <div className="mt-3 text-gray-400 space-y-2 leading-relaxed border-t border-gray-800/80 pt-2 transition-all">
                <p>
                  Conforme requisitos fiscais da <strong>FVS</strong>, utilize os CPFs pré-alocados no banco para concluir o onboarding de cada conta:
                </p>
                <div className="space-y-1.5 font-mono text-[11px] bg-black/40 p-2 rounded">
                  <div className="flex items-center justify-between text-yellow-500">
                    <span>Diego Alves CPF:</span>
                    <span className="font-bold underline">013.949.543-60</span>
                  </div>
                  <div className="flex items-center justify-between text-yellow-500/85">
                    <span>Marcelo Admin CPF:</span>
                    <span className="font-bold underline">001.111.222-33</span>
                  </div>
                  <div className="flex items-center justify-between text-[#FF3B30]">
                    <span>Tiago Souza CPF:</span>
                    <span className="font-bold underline">222.333.444-09</span>
                  </div>
                </div>
                <p className="text-[10px] text-gray-500 italic block mt-1">
                  * Tente inserir números errados para observar o bloqueio anti-brute force automático após 5 tentativas.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Footer Branding credits */}
      <div className="mt-8 text-[11px] text-gray-500 uppercase tracking-widest font-mono text-center z-10 select-none">
        FVS Digital Advisor © 2026 · Premium Member Space
      </div>
    </div>
  );
}
