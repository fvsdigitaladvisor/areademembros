/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { User, Product } from '../types';
import { LogOut, Search, Lock, Unlock, ExternalLink, Settings, Sparkles, SlidersHorizontal } from 'lucide-react';

interface MemberDashboardProps {
  user: User;
  onLogout: () => void;
  onSwitchToAdmin: () => void;
}

export default function MemberDashboard({ user, onLogout, onSwitchToAdmin }: MemberDashboardProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'active' | 'locked'>('all');
  const [redirectingId, setRedirectingId] = useState<string | null>(null);

  useEffect(() => {
    fetchProducts();
  }, []);

  const fetchProducts = async () => {
    try {
      const response = await fetch('/api/products');
      if (response.ok) {
        const data = await response.json();
        setProducts(data);
      }
    } catch (err) {
      console.error('Failed to retrieve products:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleProductClick = async (product: Product) => {
    setRedirectingId(product.id);
    try {
      const response = await fetch(`/api/products/${product.id}/go`);
      if (response.ok) {
        const data = await response.json();
        // Securely open access/purchase link resolved by server
        if (data.redirectUrl) {
          window.open(data.redirectUrl, '_blank');
        }
      }
    } catch (err) {
      console.error('Redirection error:', err);
    } finally {
      setRedirectingId(null);
    }
  };

  // Pre-filter products based on search term and active status selection
  const filteredProducts = products.filter((p) => {
    const matchesSearch =
      p.display_name.toLowerCase().includes(search.toLowerCase()) ||
      p.description.toLowerCase().includes(search.toLowerCase());

    if (!matchesSearch) return false;

    if (filterType === 'active') return p.is_active;
    if (filterType === 'locked') return !p.is_active;
    return true;
  });

  return (
    <div className="min-h-screen bg-[#15171B] text-white font-sans flex flex-col">
      {/* Header Bar aligned with Immersive UI specification */}
      <header className="bg-[#15171B] border-b border-[#3A3D42]/30 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
          {/* Logo */}
          <div className="flex items-center gap-3 font-display">
            <div className="w-10 h-10 bg-[#E2241A] rounded-sm flex items-center justify-center font-bold text-xl shadow-[0_0_15px_rgba(226,36,26,0.5)]">
              FVS
            </div>
            <div className="flex flex-col">
              <span className="text-lg font-bold tracking-widest uppercase font-mono leading-none text-white">Digital Advisor</span>
              <span className="text-[10px] text-[#E2241A] tracking-[0.3em] font-medium uppercase font-sans leading-none pt-1">Marketing & IA Consultancy</span>
            </div>
          </div>

          {/* Profile & Controls Pills */}
          <div className="flex items-center gap-4">
            {/* Admin control bypass */}
            {user.role === 'admin' && (
              <button
                onClick={onSwitchToAdmin}
                className="hidden sm:flex items-center gap-2 bg-[#E2241A]/10 hover:bg-[#E2241A]/20 text-[#FF3B30] border border-[#E2241A]/30 h-10 px-4 rounded-lg text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer"
              >
                <Settings className="w-4 h-4" />
                Painel Administrativo
              </button>
            )}

            {/* Custom rounded border container pill */}
            <div className="flex items-center gap-4 bg-[#22252A] px-4 py-2 rounded-full border border-[#3A3D42]">
              <div className="hidden md:block text-right">
                <p className="text-xs font-bold leading-tight text-white">{user.full_name}</p>
                <p className="text-[10px] text-[#6B7079] leading-tight font-mono">{user.email}</p>
              </div>
              {user.avatar ? (
                <img
                  src={user.avatar}
                  alt={user.full_name}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full border border-[#E2241A] bg-gray-800"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#E2241A] to-[#FF5A4D] border border-[#E2241A] text-white font-bold flex items-center justify-center text-xs uppercase select-none">
                  {user.full_name?.substring(0, 2)}
                </div>
              )}
              <button
                onClick={onLogout}
                title="Encerrar Sessão"
                className="p-1 text-[#6B7079] hover:text-[#E2241A] transition-colors cursor-pointer"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full z-10">
        {/* Elegant welcome line layout and count */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 mb-8 border-b border-[#3A3D42]/20 pb-6">
          <div>
            <h2 className="text-3xl font-bold tracking-tight mb-1 text-white font-display">Área de Membros</h2>
            <p className="text-[#6B7079] text-sm italic">Acesse suas mentorias e ferramentas exclusivas com proteção de acesso fiscal.</p>
          </div>
          <div className="flex gap-2">
            <span className="px-3 py-1.5 rounded bg-[#E2241A]/10 border border-[#E2241A]/30 text-[#E2241A] text-[10px] font-bold uppercase tracking-wider font-mono">
              {products.filter((p) => p.is_active).length} Produtos Ativos
            </span>
          </div>
        </div>

        {/* Banner with support for admins */}
        {user.role === 'admin' && (
          <div className="mb-8 p-6 bg-gradient-to-r from-[#22252A] to-[#15171B] border border-dashed border-[#3A3D42] rounded-xl flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <p className="text-white text-sm font-semibold">Modo Administrador Ativo</p>
              <p className="text-[#6B7079] text-xs">Você pode gerenciar o catálogo, visualizar logs de auditoria e gerenciar chaves de CPF.</p>
            </div>
            <button
              onClick={onSwitchToAdmin}
              className="flex items-center gap-2 bg-[#E2241A] hover:bg-[#FF3B30] text-white px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 animate-spin-slow" /> Painel Geral Admin
            </button>
          </div>
        )}

        {/* Filters and Search utilities */}
        <div className="flex flex-col md:flex-row gap-4 justify-between items-center mb-8 bg-[#22252A] p-4 rounded-xl border border-[#3A3D42]/30">
          {/* Search Box */}
          <div className="relative w-full md:max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6B7079]" />
            <input
              type="text"
              placeholder="Pesquisar ferramentas e produtos..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-11 pl-11 pr-4 bg-[#15171B] border border-[#3A3D42] rounded-lg text-sm text-white placeholder-[#6B7079] focus:outline-none focus:border-[#E2241A] transition-colors"
            />
          </div>

          {/* Quick Selection Filters */}
          <div className="flex items-center gap-1.5 w-full md:w-auto overflow-x-auto pb-1 md:pb-0 font-sans">
            <span className="text-xs text-[#6B7079] font-mono uppercase tracking-wider flex items-center gap-1 mr-2 flex-shrink-0">
              <SlidersHorizontal className="w-3.5 h-3.5" /> Filtrar:
            </span>

            <button
              onClick={() => setFilterType('all')}
              className={`h-9 px-4 rounded-lg text-xs font-semibold tracking-wider transition-colors cursor-pointer select-none ${
                filterType === 'all'
                  ? 'bg-gray-800 border border-[#3A3D42] text-white'
                  : 'text-[#6B7079] hover:text-white border border-transparent'
              }`}
            >
              Todos ({products.length})
            </button>

            <button
              onClick={() => setFilterType('active')}
              className={`h-9 px-4 rounded-lg text-xs font-semibold tracking-wider transition-colors cursor-pointer select-none flex items-center gap-1.5 ${
                filterType === 'active'
                  ? 'bg-[#E2241A]/10 border border-[#E2241A]/40 text-[#FF3B30]'
                  : 'text-[#6B7079] hover:text-white border border-transparent'
              }`}
            >
              <div className="w-1.5 h-1.5 rounded-full bg-[#FF3B30] animate-ping" />
              Ativos ({products.filter((p) => p.is_active).length})
            </button>

            <button
              onClick={() => setFilterType('locked')}
              className={`h-9 px-4 rounded-lg text-xs font-semibold tracking-wider transition-colors cursor-pointer select-none flex items-center gap-1.5 ${
                filterType === 'locked'
                  ? 'bg-gray-850 border border-gray-750 text-gray-300'
                  : 'text-[#6B7079] hover:text-white border border-transparent'
              }`}
            >
              <Lock className="w-3 h-3 text-[#6B7079]" />
              Bloqueados ({products.filter((p) => !p.is_active).length})
            </button>
          </div>
        </div>

        {/* Grid Display */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="w-10 h-10 border-4 border-[#E2241A]/20 border-t-[#E2241A] rounded-full animate-spin mb-4" />
            <p className="text-sm font-mono text-[#6B7079]">Carregando catálogo de consultoria...</p>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="text-center py-16 bg-gray-900/10 border border-dashed border-[#3A3D42] rounded-xl font-sans">
            <Lock className="w-10 h-10 text-[#6B7079] mx-auto mb-3" />
            <span className="text-gray-400 text-sm font-display font-semibold block">Nenhum produto encontrado</span>
            <span className="text-[#6B7079] text-xs mt-1 block">Tente revisar seus filtros ou termo de busca.</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {filteredProducts.map((p) => {
              const active = p.is_active;
              return (
                <div
                  key={p.id}
                  onClick={() => handleProductClick(p)}
                  className={`group relative flex flex-col h-[385px] rounded-2xl overflow-hidden cursor-pointer select-none transition-all duration-300 ${
                    active 
                      ? 'bg-[#181a1e] border-2 border-[#E2241A] shadow-[0_0_20px_rgba(226,36,26,0.15)] hover:shadow-[0_0_30px_rgba(226,36,26,0.25)] hover:scale-[1.02]' 
                      : 'bg-[#181a1e]/80 border border-zinc-800/80 opacity-75 hover:opacity-100 hover:scale-[1.02] hover:border-zinc-700/80 hover:bg-[#1c1e22]'
                  }`}
                >
                  {/* Top-Right Indicator Dot mimicking pixel-perfect layout from the print */}
                  {active ? (
                    <div className="absolute top-4 right-4 w-2.5 h-2.5 rounded-full bg-[#FF3B30] shadow-[0_0_10px_#FF3B30] z-20 animate-pulse" />
                  ) : (
                    <div className="absolute top-4 right-4 w-2 h-2 rounded-full bg-zinc-700/60 z-20" />
                  )}

                  {/* Thumbnail Image Container taking ~68% of card */}
                  <div className="relative h-[260px] w-full bg-[#111215] overflow-hidden">
                    <img
                      src={p.image_url || 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?q=80&w=600'}
                      alt={p.display_name}
                      referrerPolicy="no-referrer"
                      className={`w-full h-full object-cover transition-all duration-750 ease-out ${
                        active ? 'group-hover:scale-105' : 'grayscale-[40%] brightness-[40%] group-hover:scale-103'
                      }`}
                    />

                    {/* Locked View Overlays based perfectly on the screenshot design */}
                    {!active && (
                      <div className="absolute inset-0 bg-black/35 flex flex-col items-center justify-center z-10 p-4 transition-colors duration-350 group-hover:bg-black/25">
                        {/* Circular Lock icon in the dead center */}
                        <div className="w-11 h-11 rounded-full border border-white/10 bg-black/60 flex items-center justify-center mb-3 text-zinc-300 shadow-md group-hover:scale-105 group-hover:text-white transition-all duration-300">
                          <Lock className="w-4 h-4 stroke-[1.8]" />
                        </div>
                        {/* Capsule button: LIBERAR DESBLOQUEIO */}
                        <div className="bg-[#0b0c0f]/95 border border-white/5 text-[9px] font-extrabold uppercase tracking-widest text-[#d1d5db] px-4 py-2 rounded shadow-lg font-sans transition-all duration-200 hover:brightness-110">
                          LIBERAR DESBLOQUEIO
                        </div>
                      </div>
                    )}

                    {/* Active Route Loading Indicator */}
                    {redirectingId === p.id && (
                      <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center z-25 backdrop-blur-sm">
                        <div className="w-8 h-8 border-2 border-[#E2241A]/25 border-t-[#E2241A] rounded-full animate-spin mb-2" />
                        <span className="text-[9px] font-mono uppercase tracking-widest text-[#FF3B30] font-bold">Acessando...</span>
                      </div>
                    )}
                  </div>

                  {/* Lower Label and Status Section */}
                  <div className="flex-1 p-5 flex flex-col justify-between bg-[#1f2125]">
                    <div>
                      <h3 
                        className={`text-[13px] font-bold tracking-tight text-white line-clamp-2 leading-snug font-sans transition-colors ${
                          active ? 'text-white' : 'text-zinc-300 group-hover:text-white'
                        }`}
                        title={p.display_name}
                      >
                        {p.display_name}
                      </h3>
                    </div>

                    <div className="flex items-center justify-between mt-2 pt-2 border-t border-zinc-800/50">
                      {active ? (
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-[#FF3B30] shadow-[0_0_6px_#FF3B30] inline-block animate-pulse" />
                          <span className="text-[#FF3B30] text-[10px] font-black uppercase tracking-wider font-sans select-none">
                            ACESSO LIBERADO
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 text-[#C5A85C] hover:text-[#d9bc70] transition-colors text-[10.5px] font-bold tracking-wide select-none">
                          <span>Adquirir Acesso</span>
                          <span className="text-[11px] font-sans">↗</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Immersive Theme Bottom Bar */}
      <footer className="px-4 sm:px-10 py-4 bg-[#0a0a0a] border-t border-[#3A3D42]/30 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs select-none">
        <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6 text-center sm:text-left">
          <p className="text-[10px] text-[#6B7079] uppercase tracking-widest">© 2026 FVS Digital Advisor</p>
          <div className="hidden sm:block h-3 w-px bg-[#3A3D42]"></div>
          <p className="text-[10px] text-[#6B7079] uppercase tracking-widest font-mono">
            CPF Verificado:{' '}
            <span className="text-white font-mono bg-gray-900 border border-gray-800 rounded px-1.5 py-0.5 ml-1">
              {user.cpf ? `${user.cpf.substring(0, 3)}.${user.cpf.substring(3, 6)}.***-**` : 'SIM'}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-green-500 shadow-[0_0_5px_rgba(34,197,94,0.5)]"></div>
            <span className="text-[9px] text-green-500 uppercase font-bold tracking-tighter">Worker Edge Active</span>
          </div>
          <div className="w-px h-3 bg-[#3A3D42]"></div>
          <span className="text-[9px] text-[#6B7079] uppercase font-bold tracking-tighter">Cloudflare D1 Platform</span>
        </div>
      </footer>
    </div>
  );
}
