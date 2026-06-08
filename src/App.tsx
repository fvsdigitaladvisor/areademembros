/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import LoginView from './components/LoginView';
import CpfVerificationView from './components/CpfVerificationView';
import MemberDashboard from './components/MemberDashboard';
import AdminDashboard from './components/AdminDashboard';
import { User, AuthState } from './types';

export default function App() {
  const [auth, setAuth] = useState<AuthState>({
    user: null,
    loading: true,
  });

  const [isAdminView, setIsAdminView] = useState(false);

  // Fetch current user session status
  const checkUserSession = async () => {
    try {
      const response = await fetch('/api/auth/me');
      if (response.ok) {
        const data = await response.json();
        setAuth({
          user: data.user,
          loading: false,
          needsCpfVerification: data.user && data.user.cpf_verified === 0,
        });
      } else {
        setAuth({ user: null, loading: false });
      }
    } catch (err) {
      console.error('Session handshaking error:', err);
      setAuth({ user: null, loading: false });
    }
  };

  useEffect(() => {
    checkUserSession();
  }, []);

  const handleLoginSuccess = (cpf_verified: boolean) => {
    // If successful login, force state update
    setAuth((prev) => ({
      ...prev,
      loading: true,
    }));
    checkUserSession();
  };

  const handleVerificationSuccess = (updatedUser: User) => {
    setAuth({
      user: updatedUser,
      loading: false,
      needsCpfVerification: false,
    });
  };

  const handleLogout = async () => {
    setAuth({ user: null, loading: true });
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch (err) {
      console.error('Logout error:', err);
    } finally {
      setAuth({ user: null, loading: false, needsCpfVerification: false });
      setIsAdminView(false);
    }
  };

  if (auth.loading) {
    return (
      <div className="min-h-screen bg-[#15171B] flex flex-col items-center justify-center p-4 font-sans">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-[#E2241A]/20 border-t-[#E2241A] rounded-full animate-spin" />
          <p className="text-xs font-mono text-gray-500 uppercase tracking-widest">
            Aguardando canal seguro FVS Advisor...
          </p>
        </div>
      </div>
    );
  }

  // Stage 1: Google login flow
  if (!auth.user) {
    return (
      <LoginView
        onLoginSuccess={handleLoginSuccess}
        onRefreshUser={checkUserSession}
      />
    );
  }

  // Stage 2: Second factor CPF Validation
  if (auth.needsCpfVerification) {
    return (
      <CpfVerificationView
        user={auth.user}
        onVerificationSuccess={handleVerificationSuccess}
        onLogout={handleLogout}
      />
    );
  }

  // Stage 3: Platform dashboards
  if (isAdminView && auth.user.role === 'admin') {
    return (
      <AdminDashboard
        currentUser={auth.user}
        onBackToMembers={() => setIsAdminView(false)}
      />
    );
  }

  return (
    <MemberDashboard
      user={auth.user}
      onLogout={handleLogout}
      onSwitchToAdmin={() => setIsAdminView(true)}
    />
  );
}
