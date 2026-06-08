/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { User, Product, AuditLog } from '../types';
import {
  Users,
  Grid,
  History,
  ArrowLeft,
  Plus,
  Edit2,
  Trash2,
  Eye,
  EyeOff,
  UserCheck,
  UserX,
  FileText,
  KeyRound,
  Unlock,
  RefreshCw,
  Search,
  CheckSquare,
  Square,
  AlertTriangle
} from 'lucide-react';

interface AdminDashboardProps {
  currentUser: User;
  onBackToMembers: () => void;
}

type TabType = 'products' | 'users' | 'logs';

export default function AdminDashboard({ currentUser, onBackToMembers }: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<TabType>('products');
  const [products, setProducts] = useState<Product[]>([]);
  const [users, setUsers] = useState<(User & { grantedProductIds: string[] })[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  // Cloudflare D1 states
  const [d1Status, setD1Status] = useState<{
    configured: boolean;
    hasAccountId: boolean;
    hasApiToken: boolean;
    hasDatabaseId: boolean;
    lastError: string | null;
    lastBootstrapSuccess: boolean | null;
    accountId: string | null;
    databaseId: string | null;
  } | null>(null);
  const [syncingD1, setSyncingD1] = useState(false);
  const [showD1Instructions, setShowD1Instructions] = useState(false);

  // Search and selector filters
  const [searchQuery, setSearchQuery] = useState('');

  // Editing structures
  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productFormData, setProductFormData] = useState({
    display_name: '',
    description: '',
    access_url: '',
    purchase_url: '',
    image_url: '',
    sort_order: 10,
    is_visible: 1
  });

  const [showUserForm, setShowUserForm] = useState(false);
  const [editingUser, setEditingUser] = useState<(User & { grantedProductIds: string[] }) | null>(null);
  const [userFormData, setUserFormData] = useState({
    full_name: '',
    email: '',
    cpf: '',
    role: 'user' as const,
    status: 'pending' as const,
    grantedProductIds: [] as string[]
  });

  // Load backend data dependencies
  useEffect(() => {
    loadAllData();
  }, [activeTab]);

  const loadD1Status = async () => {
    try {
      const res = await fetch('/api/admin/d1-status');
      if (res.ok) {
        setD1Status(await res.json());
      }
    } catch (err) {
      console.error('Error fetching D1 status:', err);
    }
  };

  const handleForceD1Sync = async () => {
    setSyncingD1(true);
    try {
      const res = await fetch('/api/admin/d1-sync', { method: 'POST' });
      const result = await res.json();
      setD1Status(result);
      if (res.ok) {
        if (result.lastError) {
          alert(`Sincronização processada, mas o D1 retornou um erro: ${result.lastError}`);
        } else {
          alert('Sincronização com Cloudflare D1 refeita com sucesso!');
        }
        // Reload all datasets because they might have been seed-synced or pulled
        if (activeTab === 'products') {
          const resP = await fetch('/api/admin/products');
          if (resP.ok) setProducts(await resP.json());
        } else if (activeTab === 'users') {
          const resP = await fetch('/api/admin/products');
          if (resP.ok) setProducts(await resP.json());
          const resU = await fetch('/api/admin/users');
          if (resU.ok) setUsers(await resU.json());
        } else if (activeTab === 'logs') {
          const resL = await fetch('/api/admin/logs');
          if (resL.ok) setLogs(await resL.json());
        }
      } else {
        alert(`Erro na resposta da Sincronia: ${result.error || 'Erro desconhecido.'}`);
      }
    } catch (err: any) {
      alert(`Falha de comunicação: ${err.message || err}`);
    } finally {
      setSyncingD1(false);
    }
  };

  const loadAllData = async () => {
    setLoading(true);
    try {
      // Refresh status on every load triggered
      loadD1Status();

      if (activeTab === 'products') {
        const res = await fetch('/api/admin/products');
        if (res.ok) setProducts(await res.json());
      } else if (activeTab === 'users') {
        // Fetch products first so we can map checkboxes in User modal
        const prodRes = await fetch('/api/admin/products');
        if (prodRes.ok) setProducts(await prodRes.json());

        const userRes = await fetch('/api/admin/users');
        if (userRes.ok) setUsers(await userRes.json());
      } else if (activeTab === 'logs') {
        const logRes = await fetch('/api/admin/logs');
        if (logRes.ok) setLogs(await logRes.json());
      }
    } catch (err) {
      console.error('Failed to fill admin data panels:', err);
    } finally {
      setLoading(false);
    }
  };

  // ==================== PRODUCTS FORM OPERATIONS ====================

  const openProductCreate = () => {
    setEditingProduct(null);
    setProductFormData({
      display_name: '',
      description: '',
      access_url: '',
      purchase_url: '',
      image_url: '',
      sort_order: products.length + 10,
      is_visible: 1
    });
    setShowProductForm(true);
  };

  const openProductEdit = (p: Product) => {
    setEditingProduct(p);
    setProductFormData({
      display_name: p.display_name,
      description: p.description || '',
      access_url: p.access_url,
      purchase_url: p.purchase_url,
      image_url: p.image_url || '',
      sort_order: p.sort_order,
      is_visible: p.is_visible
    });
    setShowProductForm(true);
  };

  const handleProductSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editingProduct ? `/api/admin/products/${editingProduct.id}` : '/api/admin/products';
    const method = editingProduct ? 'PUT' : 'POST';

    try {
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(productFormData)
      });

      if (response.ok) {
        setShowProductForm(false);
        setEditingProduct(null);
        loadAllData();
      } else {
        const errorData = await response.json();
        alert(`Erro ao salvar produto: ${errorData.error}`);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteProduct = async (id: string, name: string) => {
    if (!confirm(`Deseja realmente excluir o produto "${name}" permanentemente? Isso removerá o acesso de todos os alunos a ele.`)) return;
    try {
      const res = await fetch(`/api/admin/products/${id}`, { method: 'DELETE' });
      if (res.ok) loadAllData();
    } catch (err) {
      console.error(err);
    }
  };

  // ==================== USERS FORM OPERATIONS ====================

  const openUserCreate = () => {
    setEditingUser(null);
    setUserFormData({
      full_name: '',
      email: '',
      cpf: '',
      role: 'user',
      status: 'pending',
      grantedProductIds: []
    });
    setShowUserForm(true);
  };

  const openUserEdit = (u: User & { grantedProductIds: string[] }) => {
    setEditingUser(u);
    setUserFormData({
      full_name: u.full_name,
      email: u.email,
      cpf: u.cpf,
      role: u.role,
      status: u.status,
      grantedProductIds: u.grantedProductIds || []
    });
    setShowUserForm(true);
  };

  const handleUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editingUser ? `/api/admin/users/${editingUser.id}` : '/api/admin/users';
    const method = editingUser ? 'PUT' : 'POST';

    try {
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userFormData)
      });

      if (response.ok) {
        setShowUserForm(false);
        setEditingUser(null);
        loadAllData();
      } else {
        const errorData = await response.json();
        alert(`Erro ao salvar aluno: ${errorData.error}`);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteUser = async (u: User) => {
    if (u.id === currentUser.id) {
       alert('Você não pode excluir sua própria conta de administrador ativa.');
       return;
    }
    if (!confirm(`Deseja excluir o aluno "${u.full_name}" e revogar todas as suas licenças? Esta ação registrará um log permanente.`)) return;
    try {
      const res = await fetch(`/api/admin/users/${u.id}`, { method: 'DELETE' });
      if (res.ok) loadAllData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleUnlockUser = async (id: string, name: string) => {
    try {
      const response = await fetch(`/api/admin/users/${id}/unlock`, { method: 'POST' });
      if (response.ok) {
        alert(`Tentativas zeradas e login de ${name} destravado com sucesso!`);
        loadAllData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleResetGoogleSeal = async (id: string, name: string) => {
    if (!confirm(`Isso removerá a associação Google vinculada de ${name}. No próximo acesso, ele deverá confirmar seu CPF e selar a conta novamente. Continuar?`)) return;
    try {
      const response = await fetch(`/api/admin/users/${id}/reset-seal`, { method: 'POST' });
      if (response.ok) {
        alert(`Licença de ${name} limpa / resetada. Pendente de nova validação CPF.`);
        loadAllData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const generateRandomValidCPF = () => {
    const num = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
    
    let sum = 0;
    for (let i = 0; i < 9; i++) {
      sum += num[i] * (10 - i);
    }
    let rest = sum % 11;
    const d1 = rest < 2 ? 0 : 11 - rest;
    num.push(d1);
    
    sum = 0;
    for (let i = 0; i < 10; i++) {
      sum += num[i] * (11 - i);
    }
    rest = sum % 11;
    const d2 = rest < 2 ? 0 : 11 - rest;
    num.push(d2);
    
    const raw = num.join('');
    const formatted = `${raw.substring(0,3)}.${raw.substring(3,6)}.${raw.substring(6,9)}-${raw.substring(9,11)}`;
    setUserFormData(prev => ({ ...prev, cpf: formatted }));
  };

  // Toggle checklist for bulk checkbox products inside the User edit/create modal
  const toggleUserProductCheckbox = (productId: string) => {
    setUserFormData((prev) => {
      const alreadyGranted = prev.grantedProductIds.includes(productId);
      const newGranted = alreadyGranted
        ? prev.grantedProductIds.filter((pId) => pId !== productId)
        : [...prev.grantedProductIds, productId];
      return { ...prev, grantedProductIds: newGranted };
    });
  };

  // Bulk actions checklist helpers under RF-ADM-07
  const grantAllProductsToUser = () => {
    const allProdIds = products.map((p) => p.id);
    setUserFormData((prev) => ({ ...prev, grantedProductIds: allProdIds }));
  };

  const clearAllProductsFromUser = () => {
    setUserFormData((prev) => ({ ...prev, grantedProductIds: [] }));
  };

  // Mask CPF display for list views (eg: 111.444.***-**)
  const maskCPF = (cpf: string) => {
    const clean = cpf.replace(/\D/g, '');
    if (clean.length !== 11) return cpf;
    return `${clean.substring(0, 3)}.${clean.substring(3, 6)}.***-**`;
  };

  // Filter lists based on search typing
  const filteredUsers = users.filter(
    (u) =>
      u.full_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.cpf?.includes(searchQuery)
  );

  const filteredProducts = products.filter((p) => p.display_name.toLowerCase().includes(searchQuery.toLowerCase()));

  return (
    <div className="min-h-screen bg-[#15171B] text-white flex font-sans">
      {/* SIDEBAR NAVIGATION PANEL */}
      <aside className="w-64 bg-[#15171B] border-r border-[#3A3D42]/30 flex flex-col justify-between shrink-0">
        <div>
          {/* Brand header from Immersive UI specifications */}
          <div className="p-6 border-b border-[#3A3D42]/30 font-display">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-8 h-8 bg-[#E2241A] rounded-sm flex items-center justify-center font-bold text-md shadow-[0_0_15px_rgba(226,36,26,0.5)] text-white select-none">
                FVS
              </div>
              <span className="text-sm font-bold tracking-widest uppercase font-mono text-white leading-none">Advisor Control</span>
            </div>
            <p className="text-[9px] font-mono tracking-[0.2em] text-[#E2241A] uppercase font-bold">Admin Panel Level 1</p>
          </div>

          <nav className="p-4 space-y-1">
            <button
              onClick={() => {
                setActiveTab('products');
                setSearchQuery('');
              }}
              className={`w-full flex items-center gap-3 px-4 h-11 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer text-left ${
                activeTab === 'products'
                  ? 'bg-[#E2241A] text-white shadow-[0_0_15px_rgba(226,36,26,0.35)]'
                  : 'text-gray-400 hover:bg-[#22252A] hover:text-white border-l-2 border-transparent hover:border-[#E2241A]/50'
              }`}
            >
              <Grid className="w-4 h-4" />
              <span>Gerenciar Produtos</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('users');
                setSearchQuery('');
              }}
              className={`w-full flex items-center gap-3 px-4 h-11 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer text-left ${
                activeTab === 'users'
                  ? 'bg-[#E2241A] text-white shadow-[0_0_15px_rgba(226,36,26,0.35)]'
                  : 'text-gray-400 hover:bg-[#22252A] hover:text-white border-l-2 border-transparent hover:border-[#E2241A]/50'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Controle de Alunos</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('logs');
                setSearchQuery('');
              }}
              className={`w-full flex items-center gap-3 px-4 h-11 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer text-left ${
                activeTab === 'logs'
                  ? 'bg-[#E2241A] text-white shadow-[0_0_15px_rgba(226,36,26,0.35)]'
                  : 'text-gray-400 hover:bg-[#22252A] hover:text-white border-l-2 border-transparent hover:border-[#E2241A]/50'
              }`}
            >
              <History className="w-4 h-4" />
              <span>Logs de Auditoria</span>
            </button>
          </nav>

          {/* Cloudflare D1 Sync Status Widget */}
          <div className="mx-4 mt-4 p-3 bg-gray-900/60 rounded-lg border border-gray-805 font-sans">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[9px] font-mono tracking-wider text-gray-500 uppercase">BANCO DE DADOS</span>
              {d1Status ? (
                d1Status.configured ? (
                  d1Status.lastError ? (
                    <span className="px-1.5 py-0.5 bg-red-950/40 text-red-400 border border-red-900/40 rounded text-[8px] font-mono font-bold uppercase animate-pulse">
                      D1 ERRO
                    </span>
                  ) : (
                    <span className="px-1.5 py-0.5 bg-green-950/40 text-green-400 border border-green-900/40 rounded text-[8px] font-mono font-bold uppercase">
                      D1 ATIVO
                    </span>
                  )
                ) : (
                  <span className="px-1.5 py-0.5 bg-amber-950/40 text-amber-400 border border-amber-900/40 rounded text-[8px] font-mono font-bold uppercase">
                    MODO LOCAL
                  </span>
                )
              ) : (
                <span className="text-[8px] text-gray-500 font-mono">Buscando...</span>
              )}
            </div>

            {d1Status && (
              <div className="space-y-2">
                {d1Status.configured ? (
                  d1Status.lastError ? (
                    <div>
                      <p className="text-[10px] text-gray-400 leading-snug">
                        Erro ao conectar com Cloudflare D1. Verifique sua chave API.
                      </p>
                      <button
                        onClick={() => alert(`Erro retornado pelo D1:\n${d1Status.lastError}`)}
                        className="mt-1.5 text-[9px] font-mono text-[#E2241A] hover:underline block text-left"
                      >
                        Ver Detalhes do Erro
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[9px] text-gray-400 font-mono">
                        <span>Conta:</span>
                        <span className="text-gray-300">{d1Status.accountId}</span>
                      </div>
                      <div className="flex justify-between text-[9px] text-gray-400 font-mono">
                        <span>Tabelas:</span>
                        <span className="text-green-400">Verificadas OK</span>
                      </div>
                    </div>
                  )
                ) : (
                  <div>
                    <p className="text-[10px] text-gray-400 leading-snug">
                      Modo local ativo provisoriamente. Ative sincronia persistente Cloudflare D1.
                    </p>
                    <button
                      onClick={() => setShowD1Instructions(true)}
                      className="mt-2 w-full text-center py-1 bg-gray-800 hover:bg-gray-750 text-amber-400 border border-amber-900/40 hover:border-amber-500/30 text-[9px] font-medium uppercase rounded tracking-wider cursor-pointer"
                    >
                      Configurar Cloud D1
                    </button>
                  </div>
                )}

                <button
                  onClick={handleForceD1Sync}
                  disabled={syncingD1}
                  className="w-full h-7 bg-gray-800 hover:bg-gray-750 disabled:bg-gray-900 border border-gray-700 text-white rounded text-[9px] font-bold uppercase tracking-widest flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition-all mt-1"
                >
                  <RefreshCw className={`w-2.5 h-2.5 ${syncingD1 ? 'animate-spin text-red-500' : 'text-red-500'}`} />
                  {syncingD1 ? 'Carregando...' : 'Testar / Conectar'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Back control */}
        <div className="p-4 border-t border-[#3A3D42]/30 bg-gray-950/20">
          <button
            onClick={onBackToMembers}
            className="w-full h-11 bg-gray-800 hover:bg-gray-750 text-gray-300 font-bold text-xs uppercase tracking-wider rounded-lg flex items-center justify-center gap-2 transition-colors border border-gray-700/50 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#E2241A]" />
            Voltar À Área Membros
          </button>
        </div>
      </aside>

      {/* PRIMARY DESKTOP WORKSPACE */}
      <main className="flex-1 flex flex-col overflow-y-auto">
        {/* Top bar status line */}
        <header className="h-20 bg-[#22252A]/40 border-b border-[#3A3D42]/20 px-8 flex items-center justify-between shadow-sm">
          <h2 className="text-lg font-bold font-display uppercase tracking-wider">
            {activeTab === 'products' && 'Catálogo de Produtos'}
            {activeTab === 'users' && 'Alunos & Acessos de Licenças (D1)'}
            {activeTab === 'logs' && 'Histórico de Ações & Logs de Auditoria'}
          </h2>

          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-green-500 shadow-[0_0_5px_rgba(34,197,94,0.5)] animate-pulse" />
            <span className="text-[10px] font-mono uppercase text-[#6B7079] leading-none">
              D1 Cloud Run - Banco Conectado: {currentUser.email}
            </span>
          </div>
        </header>

        <div className="p-8 max-w-7xl w-full mx-auto">
          {/* SEARCH & TRIGGER UTILITIES */}
          <div className="flex gap-4 items-center justify-between mb-8 bg-[#22252A] p-4 rounded-xl border border-gray-800">
            <div className="relative w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  activeTab === 'products' ? 'Buscar produtos...' : 'Buscar Alunos por e-mail, CPF...'
                }
                className="w-full h-10 pl-10 pr-4 bg-gray-950/80 border border-gray-800 rounded-lg text-xs placeholder-gray-500 focus:outline-none focus:border-[#E2241A]"
              />
            </div>

            {activeTab === 'products' && (
              <button
                onClick={openProductCreate}
                className="h-10 bg-[#E2241A] hover:bg-[#ff3024] cursor-pointer text-white font-bold text-xs uppercase px-4 rounded-lg flex items-center gap-2 transition-colors font-display"
              >
                <Plus className="w-4 h-4" /> Cadastrar Produto
              </button>
            )}

            {activeTab === 'users' && (
              <button
                onClick={openUserCreate}
                className="h-10 bg-[#E2241A] hover:bg-[#ff3024] cursor-pointer text-white font-bold text-xs uppercase px-4 rounded-lg flex items-center gap-2 transition-colors font-display"
              >
                <Plus className="w-4 h-4" /> Pré-cadastrar Aluno
              </button>
            )}
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center py-24">
              <div className="w-8 h-8 border-3 border-[#E2241A]/20 border-t-[#E2241A] rounded-full animate-spin mb-3" />
              <p className="text-xs text-gray-400 font-mono">Carregando painel de administração...</p>
            </div>
          ) : (
            <>
              {/* TAB 1: PRODUCTS DATAGRID */}
              {activeTab === 'products' && (
                <div className="bg-[#22252A] rounded-xl border border-gray-800 overflow-hidden shadow-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#15171B] text-gray-400 font-mono uppercase text-[10px] tracking-wider border-b border-gray-900">
                      <tr>
                        <th className="p-4 w-12">Ord</th>
                        <th className="p-4">Produto</th>
                        <th className="p-4">Link de Acesso</th>
                        <th className="p-4">Link de Compra</th>
                        <th className="p-4 w-28">Visibilidade</th>
                        <th className="p-4 w-28 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-900">
                      {filteredProducts.map((p) => (
                        <tr key={p.id} className="hover:bg-gray-805/30 transition-colors">
                          <td className="p-4 font-mono font-bold text-[#FF3B30]">{p.sort_order}</td>
                          <td className="p-4">
                            <div className="flex items-center gap-3">
                              <img
                                src={p.image_url}
                                alt={p.display_name}
                                referrerPolicy="no-referrer"
                                className="w-10 h-10 object-cover rounded border border-gray-800"
                              />
                              <div>
                                <span className="block font-bold text-gray-200">{p.display_name}</span>
                                <span className="text-[10px] text-gray-500 truncate max-w-xs block">
                                  {p.description || 'Sem descrição.'}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="p-4 font-mono text-gray-450 truncate max-w-[150px]" title={p.access_url}>
                            {p.access_url}
                          </td>
                          <td className="p-4 font-mono text-gray-450 truncate max-w-[150px]" title={p.purchase_url}>
                            {p.purchase_url}
                          </td>
                          <td className="p-4">
                            {p.is_visible === 1 ? (
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-emerald-950/40 border border-emerald-900/35 text-emerald-400 rounded-full font-mono text-[10px]">
                                <Eye className="w-3 h-3" /> Visível
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-gray-900 border border-gray-800 text-gray-500 rounded-full font-mono text-[10px]">
                                <EyeOff className="w-3 h-3" /> Oculto
                              </span>
                            )}
                          </td>
                          <td className="p-4 text-right">
                            <div className="flex justify-end gap-1.5">
                              <button
                                onClick={() => openProductEdit(p)}
                                title="Editar"
                                className="w-8 h-8 rounded bg-gray-800 border border-gray-700 hover:border-[#E2241A] transition-colors flex items-center justify-center cursor-pointer"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteProduct(p.id, p.display_name)}
                                title="Excluir"
                                className="w-8 h-8 rounded bg-gray-800 border border-gray-700 hover:bg-red-950/40 hover:text-red-400 transition-colors flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* TAB 2: STUDENTS CATALOG */}
              {activeTab === 'users' && (
                <div className="bg-[#22252A] rounded-xl border border-gray-800 overflow-hidden shadow-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#15171B] text-gray-400 font-mono uppercase text-[10px] tracking-wider border-b border-gray-900">
                      <tr>
                        <th className="p-4">Nome & E-mail</th>
                        <th className="p-4">Identidade Fiscal (CPF)</th>
                        <th className="p-4">Status & G. Sub</th>
                        <th className="p-4">Produtos Ativos</th>
                        <th className="p-4 w-44 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-900 text-gray-350">
                      {filteredUsers.map((u) => {
                        const isLocked = u.status === 'locked' || (u.cpf_locked_until && u.cpf_locked_until > Date.now());
                        return (
                          <tr key={u.id} className="hover:bg-gray-805/30 transition-colors">
                            <td className="p-4">
                              <div>
                                <span className="block font-bold text-gray-200">{u.full_name}</span>
                                <span className="text-[10px] font-mono text-gray-500">{u.email}</span>
                                {u.role === 'admin' && (
                                  <span className="inline-block text-[9px] font-bold bg-[#E2241A] text-white px-1 mt-1 rounded font-mono uppercase">
                                    ADMIN
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="p-4">
                              <span className="font-mono">{maskCPF(u.cpf)}</span>
                            </td>
                            <td className="p-4 space-y-1.5">
                              {/* Seal status indicator and badge */}
                              <div className="flex flex-col gap-1">
                                {u.cpf_verified === 1 ? (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400 font-mono">
                                    <UserCheck className="w-3.5 h-3.5" /> SINAL SELADO ✔
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[10px] text-yellow-500 font-mono">
                                    <UserX className="w-3.5 h-3.5" /> AGUARDANDO VÍNCULO ⏳
                                  </span>
                                )}

                                {u.status === 'suspended' && (
                                  <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-red-950/20 border border-red-900/30 text-red-500 inline-block w-max">
                                    Suspenso
                                  </span>
                                )}

                                {isLocked && (
                                  <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-amber-950/20 border border-amber-900/30 text-amber-500 inline-block w-max flex items-center gap-1">
                                    <AlertTriangle className="w-3 h-3 text-amber-500" /> LOCKOUT ACT
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="p-4 max-w-xs">
                              <div className="flex flex-wrap gap-1 font-mono text-[9px]">
                                {u.grantedProductIds?.length === 0 ? (
                                  <span className="text-gray-500 italic">Nenhum</span>
                                ) : (
                                  products
                                    .filter((p) => u.grantedProductIds?.includes(p.id))
                                    .map((p) => (
                                      <span
                                        key={p.id}
                                        className="bg-gray-800 text-gray-300 border border-gray-700/50 px-1.5 py-0.5 rounded"
                                      >
                                        {p.display_name.substring(0, 15)}...
                                      </span>
                                    ))
                                )}
                              </div>
                            </td>
                            <td className="p-4 text-right">
                              <div className="flex justify-end gap-1.5 flex-wrap">
                                {/* Lockout release action */}
                                {isLocked && (
                                  <button
                                    onClick={() => handleUnlockUser(u.id, u.full_name)}
                                    title="Destravar Brute-force"
                                    className="w-7 h-7 rounded bg-[#E2241A]/10 hover:bg-[#E2241A]/20 text-[#FF3B30] border border-[#E2241A]/35 flex items-center justify-center cursor-pointer"
                                  >
                                    <Unlock className="w-3.5 h-3.5" />
                                  </button>
                                )}

                                {/* Google ID reset seal */}
                                {u.cpf_verified === 1 && (
                                  <button
                                    onClick={() => handleResetGoogleSeal(u.id, u.full_name)}
                                    title="Resetar Vínculo Google"
                                    className="w-7 h-7 rounded bg-gray-800 text-gray-400 hover:text-white border border-gray-750 hover:border-gray-650 flex items-center justify-center cursor-pointer"
                                  >
                                    <RefreshCw className="w-3.5 h-3.5" />
                                  </button>
                                )}

                                <button
                                  onClick={() => openUserEdit(u)}
                                  title="Editar Aluno / Permissões"
                                  className="w-7 h-7 rounded bg-gray-800 hover:border-[#E2241A] transition-colors flex items-center justify-center cursor-pointer border border-gray-750"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>

                                <button
                                  onClick={() => handleDeleteUser(u)}
                                  title="Deletar Aluno"
                                  className="w-7 h-7 rounded bg-gray-800 hover:bg-red-950/20 hover:text-red-500 border border-gray-750 transition-colors flex items-center justify-center cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* TAB 3: AUDIT LEDGER */}
              {activeTab === 'logs' && (
                <div className="bg-[#22252A] rounded-xl border border-gray-800 overflow-hidden shadow-xl">
                  <div className="p-4 bg-gray-900 border-b border-gray-950 flex items-center justify-between text-xs font-mono text-gray-500">
                    <span>LEDGER COMPLETO (ORDENADO POR DATA RECENTE)</span>
                    <span className="text-gray-400">{logs.length} ações mapeadas</span>
                  </div>
                  <table className="w-full text-left text-xs font-mono">
                    <thead className="bg-[#15171B] text-gray-400 uppercase text-[10px] tracking-wider border-b border-gray-950">
                      <tr>
                        <th className="p-4 w-44">Timestamp</th>
                        <th className="p-4">Ator / Responsável</th>
                        <th className="p-4">Ação</th>
                        <th className="p-4">Alvo</th>
                        <th className="p-4">Metadados JSON</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-900 text-gray-350">
                      {logs.map((l) => (
                        <tr key={l.id} className="hover:bg-gray-800/20 font-mono">
                          <td className="p-4 text-[11px] text-gray-500 truncate">
                            {new Date(l.created_at).toLocaleString('pt-BR')}
                          </td>
                          <td className="p-4 text-xs font-bold text-gray-300">
                            {l.actor_email || 'System Server Engine'}
                          </td>
                          <td className="p-4">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] border ${
                                l.action.startsWith('admin')
                                  ? 'bg-[#E2241A]/10 border-[#E2241A]/30 text-[#FF3B30]'
                                  : l.action.endsWith('success') || l.action.endsWith('sealed')
                                  ? 'bg-emerald-950/20 border-emerald-900/30 text-emerald-400'
                                  : 'bg-gray-900 border-gray-800 text-gray-400'
                              }`}
                            >
                              {l.action}
                            </span>
                          </td>
                          <td className="p-4 text-gray-200">{l.target || '-'}</td>
                          <td className="p-4 max-w-sm">
                            {l.metadata ? (
                              <pre className="text-[10px] text-gray-500 overflow-x-auto max-w-full italic px-2 py-1 bg-black/30 rounded border border-gray-850">
                                {l.metadata}
                              </pre>
                            ) : (
                              <span className="text-gray-650">-</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </main>

      {/* ==================== FORM OVERLAY: PRODUCT MUTATION MODAL ==================== */}
      {showProductForm && (
        <div className="fixed inset-0 min-h-screen bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#22252A] rounded-xl border border-gray-800 w-full max-w-4xl p-8 flex flex-col md:flex-row gap-8 shadow-2xl transition-all fade-in">
            {/* Form Fields input */}
            <form onSubmit={handleProductSubmit} className="flex-1 space-y-4">
              <h3 className="text-xl font-bold font-display text-white border-b border-gray-800 pb-3 mb-4">
                {editingProduct ? 'Editar Produto Cadastrado' : 'Cadastrar Novo Produto'}
              </h3>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5 col-span-2">
                  <label className="text-xs uppercase tracking-wider font-mono text-gray-400">Nome de Exibição (*)</label>
                  <input
                    type="text"
                    required
                    value={productFormData.display_name}
                    onChange={(e) => setProductFormData({ ...productFormData, display_name: e.target.value })}
                    placeholder="Ex: FVS n8n Automações Mestras"
                    className="w-full h-10 bg-gray-950 border border-gray-850 rounded px-3 text-xs focus:border-[#E2241A] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5 col-span-2">
                  <label className="text-xs uppercase tracking-wider font-mono text-gray-400">Descrição Comercial</label>
                  <textarea
                    rows={2}
                    value={productFormData.description}
                    onChange={(e) => setProductFormData({ ...productFormData, description: e.target.value })}
                    placeholder="Apresentação comercial e contextualização do produto físico..."
                    className="w-full bg-gray-950 border border-gray-850 rounded p-3 text-xs focus:border-[#E2241A] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-wider font-mono text-gray-400">Link de Acesso (*)</label>
                  <input
                    type="url"
                    required
                    value={productFormData.access_url}
                    onChange={(e) => setProductFormData({ ...productFormData, access_url: e.target.value })}
                    placeholder="https://fvs.com.br/sala-exclusiva"
                    className="w-full h-10 bg-gray-950 border border-gray-850 rounded px-3 text-xs focus:border-[#E2241A] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-wider font-mono text-gray-400">Link de Compra Checkout (*)</label>
                  <input
                    type="url"
                    required
                    value={productFormData.purchase_url}
                    onChange={(e) => setProductFormData({ ...productFormData, purchase_url: e.target.value })}
                    placeholder="https://fvs.com.br/checkout-stripe-kiwify"
                    className="w-full h-10 bg-gray-950 border border-gray-850 rounded px-3 text-xs focus:border-[#E2241A] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-wider font-mono text-gray-400">URL da Imagem (Drive / Unsplash)</label>
                  <input
                    type="text"
                    value={productFormData.image_url}
                    onChange={(e) => setProductFormData({ ...productFormData, image_url: e.target.value })}
                    placeholder="Aceita fotos e links de compartilhamento Google Drive"
                    className="w-full h-10 bg-gray-950 border border-gray-850 rounded px-3 text-xs focus:border-[#E2241A] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs uppercase tracking-wider font-mono text-gray-400">Ordem Ordeng</label>
                    <input
                      type="number"
                      required
                      value={productFormData.sort_order}
                      onChange={(e) => setProductFormData({ ...productFormData, sort_order: parseInt(e.target.value) || 10 })}
                      className="w-full h-10 bg-gray-950 border border-gray-850 rounded px-3 text-xs focus:border-[#E2241A] focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs uppercase tracking-wider font-mono text-gray-400">Visível no Catálogo</label>
                    <select
                      value={productFormData.is_visible}
                      onChange={(e) => setProductFormData({ ...productFormData, is_visible: parseInt(e.target.value) || 0 })}
                      className="w-full h-10 bg-gray-950 border border-gray-850 rounded px-3 text-xs focus:border-[#E2241A] focus:outline-none"
                    >
                      <option value={1}>Sim</option>
                      <option value={0}>Não</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex gap-2 pt-4 border-t border-gray-800">
                <button
                  type="submit"
                  className="flex-1 h-10 bg-[#E2241A] hover:bg-[#ff3024] cursor-pointer text-white text-xs font-bold uppercase rounded"
                >
                  Salvar Produto
                </button>
                <button
                  type="button"
                  onClick={() => setShowProductForm(false)}
                  className="px-6 h-10 bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs font-bold uppercase rounded cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </form>

            {/* LIVE PREVIEW OF NEON EFFECT GRID - RF-ADM-03 / 3.3 */}
            <div className="w-80 border-l border-gray-800 pl-8 hidden md:block">
              <h4 className="text-xs font-bold uppercase tracking-widest font-mono text-gray-400 mb-4">
                Visualização do Card (UX)
              </h4>

              <div className="space-y-6">
                <div>
                  <span className="text-[10px] font-mono text-gray-500 uppercase block mb-1.5">Estado 1: LIBERADO (NEON GLOW)</span>
                  <div className="border border-red-950 bg-[#22252A] rounded-xl overflow-hidden fvs-glow-active">
                    <div className="aspect-[16/10] bg-gray-950 overflow-hidden relative">
                      <img
                        src={productFormData.image_url || 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?q=80&w=600'}
                        alt="Preview text"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute top-2.5 left-2.5 bg-red-650 text-white font-mono text-[8px] uppercase tracking-wider px-2 py-0.5 rounded font-bold shadow animate-pulse">
                        ● Ativo
                      </div>
                    </div>
                    <div className="p-4 bg-[#22252A]">
                      <h4 className="text-xs font-bold truncate text-white">
                        {productFormData.display_name || 'Nome do Produto'}
                      </h4>
                      <p className="text-[10px] text-gray-400 mt-1 line-clamp-1">
                        {productFormData.description || 'Instância de visualização em tempo real.'}
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <span className="text-[10px] font-mono text-gray-500 uppercase block mb-1.5">Estado 2: BLOQUEADO (APAGADO)</span>
                  <div className="opacity-80 bg-[#22252A] rounded-xl overflow-hidden border border-transparent">
                    <div className="aspect-[16/10] bg-black overflow-hidden relative">
                      <img
                        src={productFormData.image_url || 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?q=80&w=600'}
                        alt="Preview text"
                        className="w-full h-full object-cover grayscale brightness-45"
                      />
                      <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center">
                        <span className="text-[9px] font-bold tracking-widest text-[#FF3B30] uppercase font-mono bg-red-950/80 border border-red-900/45 px-2 py-0.5 rounded">
                          ADQUIRIR AGORA →
                        </span>
                      </div>
                    </div>
                    <div className="p-4">
                      <h4 className="text-xs font-bold text-gray-450 truncate">
                        {productFormData.display_name || 'Nome do Produto'}
                      </h4>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== FORM OVERLAY: ALUNOS LICENSE SELECTION CONTAINER ==================== */}
      {showUserForm && (
        <div className="fixed inset-0 min-h-screen bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#22252A] rounded-xl border border-gray-800 w-full max-w-2xl p-8 flex flex-col shadow-2xl transition-all fade-in">
            <form onSubmit={handleUserSubmit} className="space-y-5">
              <h3 className="text-xl font-bold font-display text-white border-b border-gray-800 pb-3">
                {editingUser ? 'Atualizar Inscrição de Aluno' : 'Pré-cadastrar Aluno'}
              </h3>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-wider font-mono text-gray-400">Nome Completo (*)</label>
                  <input
                    type="text"
                    required
                    value={userFormData.full_name}
                    onChange={(e) => setUserFormData({ ...userFormData, full_name: e.target.value })}
                    placeholder="Ex: Pedro Soares"
                    className="w-full h-10 bg-gray-950 border border-gray-850 rounded px-3 text-xs focus:border-[#E2241A] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-wider font-mono text-gray-400">E-mail Google (*)</label>
                  <input
                    type="email"
                    required
                    value={userFormData.email}
                    onChange={(e) => setUserFormData({ ...userFormData, email: e.target.value })}
                    placeholder="aluno@gmail.com"
                    className="w-full h-10 bg-gray-950 border border-gray-850 rounded px-3 text-xs focus:border-[#E2241A] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between items-center">
                    <label className="text-xs uppercase tracking-wider font-mono text-gray-400">CPF de Autenticação (*)</label>
                    <button
                      type="button"
                      onClick={generateRandomValidCPF}
                      className="text-[10px] text-amber-500 hover:text-amber-400 underline font-mono cursor-pointer"
                    >
                      Gerar CPF Válido
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={userFormData.cpf}
                    onChange={(e) => setUserFormData({ ...userFormData, cpf: e.target.value })}
                    placeholder="Apenas dígitos ou formatado"
                    className="w-full h-10 bg-gray-950 border border-gray-850 rounded px-3 text-xs focus:border-[#E2241A] focus:outline-none font-mono"
                  />
                  <span className="text-[9px] text-gray-500 block leading-tight">Must match CPF verification algorithm.</span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs uppercase tracking-wider font-mono text-gray-400">Função Role</label>
                    <select
                      value={userFormData.role}
                      onChange={(e) => setUserFormData({ ...userFormData, role: e.target.value as any })}
                      className="w-full h-10 bg-gray-950 border border-gray-850 rounded px-3 text-xs focus:border-[#E2241A] focus:outline-none"
                    >
                      <option value="user">User / Aluno</option>
                      <option value="admin">Administrador</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs uppercase tracking-wider font-mono text-gray-400">Status</label>
                    <select
                      value={userFormData.status}
                      onChange={(e) => setUserFormData({ ...userFormData, status: e.target.value as any })}
                      className="w-full h-10 bg-gray-950 border border-gray-850 rounded px-3 text-xs focus:border-[#E2241A] focus:outline-none"
                    >
                      <option value="pending">Pendente (Aguardando CPF 1º acesso)</option>
                      <option value="active">Ativo (Confirmado)</option>
                      <option value="suspended">Suspenso</option>
                      <option value="locked">Bloqueado</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* GESTÃO DE PRODUTOS ACTIVATED CHECKBOX MATRIX - RF-ADM-06 */}
              <div className="space-y-2 border-t border-gray-850 pt-4">
                <div className="flex items-center justify-between">
                  <label className="text-xs uppercase tracking-widest font-mono text-gray-300 block">
                    Produtos Ativos / Liberados para este Aluno
                  </label>
                  {/* RF-ADM-07 Mass control actions */}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={grantAllProductsToUser}
                      className="text-[9px] uppercase tracking-wider font-mono text-emerald-400 underline cursor-pointer"
                    >
                      Selecionar Todos
                    </button>
                    <button
                      type="button"
                      onClick={clearAllProductsFromUser}
                      className="text-[9px] uppercase tracking-wider font-mono text-gray-400 underline cursor-pointer"
                    >
                      Remover Todos
                    </button>
                  </div>
                </div>

                <div className="bg-gray-950/80 rounded-lg p-4 border border-gray-850 max-h-52 overflow-y-auto space-y-2">
                  {products.length === 0 ? (
                    <span className="text-[11px] text-gray-500 block text-center">Nenhum produto cadastrado no catálogo.</span>
                  ) : (
                    products.map((p) => {
                      const isChecked = userFormData.grantedProductIds.includes(p.id);
                      return (
                        <div
                          key={p.id}
                          onClick={() => toggleUserProductCheckbox(p.id)}
                          className={`flex items-center justify-between p-2 rounded cursor-pointer transition-colors text-xs select-none ${
                            isChecked ? 'bg-[#E2241A]/5 border border-red-950 text-white' : 'hover:bg-gray-900 border border-transparent text-gray-400'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            {isChecked ? (
                              <CheckSquare className="w-4 h-4 text-[#FF3B30]" />
                            ) : (
                              <Square className="w-4 h-4 text-gray-650" />
                            )}
                            <span className="font-semibold">{p.display_name}</span>
                          </div>
                          <span className="text-[10px] text-gray-500 font-mono">ID: {p.id.substring(5, 12)}</span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="flex gap-2 pt-4 border-t border-gray-850">
                <button
                  type="submit"
                  className="flex-1 h-11 bg-[#E2241A] hover:bg-[#ff3024] cursor-pointer text-white text-xs font-bold uppercase rounded"
                >
                  Salvar Aluno & Sincronizar Acessos
                </button>
                <button
                  type="button"
                  onClick={() => setShowUserForm(false)}
                  className="px-6 h-11 bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs font-bold uppercase rounded cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CLOUDFLARE D1 INITIALIZATION STEPS MODAL */}
      {showD1Instructions && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-[#1C1E22] border border-[#3A3D42]/40 rounded-xl max-w-lg w-full overflow-hidden shadow-2xl font-sans text-left">
            <div className="p-6 border-b border-gray-800 flex justify-between items-center">
              <h3 className="text-sm font-bold uppercase tracking-widest text-[#E2241A] font-display">
                PASSO A PASSO: ATIVAR BANCO CLOUDFLARE D1
              </h3>
              <button
                type="button"
                onClick={() => setShowD1Instructions(false)}
                className="text-gray-400 hover:text-white font-mono text-xs cursor-pointer"
              >
                [ FECHAR ]
              </button>
            </div>
            
            <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto text-xs text-gray-300 leading-relaxed font-sans">
              <p className="text-gray-400 text-[11px]">
                Configurar o Cloudflare D1 garante persistência durável e de alto desempenho para todos os alunos e produtos registrados em produção.
              </p>
              
              <div className="space-y-3 font-sans">
                <div className="bg-gray-950/40 p-3 rounded border border-gray-805">
                  <span className="font-bold text-white block mb-1">1. Criar o Banco D1</span>
                  <span className="text-gray-400 block mb-1">
                    No painel da Cloudflare, acesse <strong>Workers & Pages &gt; D1</strong> e clique em <strong>Create Database</strong>. Escolha um nome e copie o <span className="text-amber-400 font-mono">D1 Database ID (UUID)</span>.
                  </span>
                </div>

                <div className="bg-gray-950/40 p-3 rounded border border-gray-805">
                  <span className="font-bold text-white block mb-1">2. Gerar Token de API com Editar D1</span>
                  <span className="text-gray-400 block mb-1">
                    Vá em <strong>My Profile &gt; API Tokens</strong>, clique em <strong>Create Token</strong> (Customizado) e configure as permissões:
                  </span>
                  <ul className="list-disc ml-4 mt-1 text-gray-400 space-y-0.5">
                    <li>Account &gt; D1 &gt; Edit</li>
                    <li>User &gt; Memberships &gt; Read</li>
                  </ul>
                </div>

                <div className="bg-gray-950/40 p-3 rounded border border-gray-805">
                  <span className="font-bold text-white block mb-1">3. Inserir no Painel AI Studio</span>
                  <span className="text-gray-400 block mb-1">
                    No menu superior de configurações de variáveis do <strong>AI Studio (Secrets)</strong> ou no arquivo `.env`, adicione as variáveis de ambiente:
                  </span>
                  <div className="bg-black/40 p-2.5 font-mono text-[10px] text-amber-500 rounded space-y-1 mt-1 border border-amber-950/20">
                    <div>CLOUDFLARE_ACCOUNT_ID=seu_id_da_conta</div>
                    <div>CLOUDFLARE_API_TOKEN=seu_api_token</div>
                    <div>CLOUDFLARE_D1_DATABASE_ID=uuid_da_database</div>
                  </div>
                </div>

                <div className="bg-gray-950/40 p-3 rounded border border-gray-805">
                  <span className="font-bold text-white block mb-1">4. Executar Bootstrapping Automático</span>
                  <span className="text-gray-400 block">
                    Após salvar, clique no botão <strong>Testar / Conectar</strong> na barra lateral do painel de administração. O sistema criará as tabelas e enviará os dados iniciais automaticamente!
                  </span>
                </div>
              </div>
            </div>
            
            <div className="p-4 bg-gray-950/40 border-t border-gray-800 text-center">
              <button
                type="button"
                onClick={() => setShowD1Instructions(false)}
                className="px-6 py-2 bg-[#E2241A] hover:bg-[#ff3024] font-bold text-xs uppercase tracking-wider text-white rounded transition-colors cursor-pointer"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
