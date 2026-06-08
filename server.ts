/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import 'dotenv/config';
import express from 'express';
import path from 'path';
import crypto from 'crypto';
import { db, validateCPF } from './server/db';
import { createServer as createViteServer } from 'vite';
import { User, Product } from './src/types';

const app = express();
const PORT = 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'fvs-digital-advisor-secure-2026-secret-key';

// Body parsers FIRST
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Helper to sign JWTs
function signJWT(payload: any): string {
  const header = { alg: 'HS256', typ: 'JWT' };
  const encodedHeader = Buffer.from(JSON.stringify(header)).toString('base64url');
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
  
  const signatureInput = `${encodedHeader}.${encodedPayload}`;
  const hmac = crypto.createHmac('sha256', JWT_SECRET);
  hmac.update(signatureInput);
  const signature = hmac.digest('base64url');
  
  return `${signatureInput}.${signature}`;
}

// Helper to verify JWTs
function verifyJWT(token: string): any | null {
  try {
    const [headerB64, payloadB64, signature] = token.split('.');
    if (!headerB64 || !payloadB64 || !signature) return null;
    
    const signatureInput = `${headerB64}.${payloadB64}`;
    const hmac = crypto.createHmac('sha256', JWT_SECRET);
    hmac.update(signatureInput);
    const expectedSignature = hmac.digest('base64url');
    
    if (signature !== expectedSignature) return null;
    
    return JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

// Helper to parse named cookie
function parseCookie(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const cookies = cookieHeader.split(';');
  for (const cookie of cookies) {
    const [key, val] = cookie.trim().split('=');
    if (key === name) {
      return val ? decodeURIComponent(val) : null;
    }
  }
  return null;
}

// Middleware to protect API routes
const requireAuth = (req: any, res: any, next: any) => {
  const cookie = req.headers.cookie;
  const token = parseCookie(cookie, 'session_token');
  if (!token) {
    return res.status(401).json({ error: 'Não autenticado' });
  }
  
  const payload = verifyJWT(token);
  if (!payload) {
    return res.status(401).json({ error: 'Sessão inválida' });
  }
  
  const user = db.getUserById(payload.userId);
  if (!user) {
    return res.status(401).json({ error: 'Usuário inexistente' });
  }
  
  if (user.status === 'suspended') {
    return res.status(403).json({ error: 'Sua conta está suspensa' });
  }
  
  req.user = user;
  req.sessionPayload = payload;
  next();
};

// Middleware for Admin permission check
const requireAdmin = (req: any, res: any, next: any) => {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Acesso restrito ao administrador' });
  }
  next();
};

// ==================== AUTHENTICATION API ROUTES ====================

// Retrieve current authenticated session
app.get('/api/auth/me', (req, res) => {
  const cookie = req.headers.cookie;
  const token = parseCookie(cookie, 'session_token');
  if (!token) {
    return res.json({ user: null });
  }

  const payload = verifyJWT(token);
  if (!payload) {
    return res.json({ user: null });
  }

  const user = db.getUserById(payload.userId);
  if (!user || user.status === 'suspended') {
    return res.json({ user: null });
  }

  res.json({
    user: {
      id: user.id,
      email: user.email,
      full_name: user.full_name,
      role: user.role,
      status: user.status,
      cpf_verified: user.cpf_verified,
      avatar: payload.avatar || ''
    }
  });
});

// Build the OAuth provider redirect URL (or state not configured status)
app.get('/api/auth/url', (req, res) => {
  const googleClientId = process.env.GOOGLE_CLIENT_ID;
  const appUrl = process.env.APP_URL || `http://${req.headers.host}`;
  const redirectUri = `${appUrl}/auth/callback`;

  if (!googleClientId) {
    return res.json({
      configured: false,
      message: 'Google Client ID não configurado no Secrets do AI Studio.',
      redirectUri
    });
  }

  const params = new URLSearchParams({
    client_id: googleClientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    prompt: 'select_account'
  });

  const url = `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
  res.json({
    configured: true,
    url,
    redirectUri
  });
});

// OAuth Callback Route
app.get(['/auth/callback', '/auth/callback/'], async (req: any, res: any) => {
  const { code } = req.query;
  const appUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
  const redirectUri = `${appUrl}/auth/callback`;

  if (!code) {
    return res.send(`
      <html>
        <body style="background-color: #15171B; color: #FFFFFF; font-family: sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0;">
          <div style="text-align: center; max-width: 500px; padding: 2rem; border-radius: 8px; background-color: #22252A; border: 1px solid #FF3B30;">
            <h2 style="color: #FF3B30; margin-bottom: 1rem;">Código de Autorização Ausente</h2>
            <p>O Google OAuth não retornou o código de autenticação.</p>
            <button onclick="window.close()" style="margin-top: 1.5rem; background-color: #E2241A; color: white; border: none; padding: 0.75rem 1.5rem; border-radius: 4px; cursor: pointer; font-weight: bold;">Fechar Janela</button>
          </div>
        </body>
      </html>
    `);
  }

  try {
    const googleClientId = process.env.GOOGLE_CLIENT_ID;
    const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;

    if (!googleClientId || !googleClientSecret) {
      throw new Error('Google OAuth Credentials are not configured in environment variables.');
    }

    // Exchange code for token
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: googleClientId,
        client_secret: googleClientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code'
      })
    });

    if (!tokenResponse.ok) {
      const errText = await tokenResponse.text();
      throw new Error(`Google token exchange failed: ${errText}`);
    }

    const tokens = await tokenResponse.json() as any;
    
    // Fetch profile
    const userinfoResponse = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` }
    });

    if (!userinfoResponse.ok) {
      throw new Error('Failed to retrieve user info from Google.');
    }

    const profile = await userinfoResponse.json() as any;
    const email = profile.email ? profile.email.toLowerCase().trim() : null;
    const googleSub = profile.sub;

    if (!email) {
      throw new Error('E-mail not provided by Google authorization context.');
    }

    // Lookup user in D1 database
    const user = db.getUserByEmail(email);
    if (!user) {
      return res.send(`
        <html>
          <body style="background-color: #15171B; color: #FFFFFF; font-family: sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0;">
            <div style="text-align: center; max-width: 500px; padding: 2rem; border-radius: 8px; background-color: #22252A; border: 1px solid #FF3B30;">
              <h2 style="color: #FF3B30; margin-bottom: 1rem;">Acesso Não Autorizado</h2>
              <p>O e-mail <strong>${email}</strong> não está cadastrado ou liberado na base de membros da FVS.</p>
              <p style="font-size: 0.9rem; color: #6B7079; margin-top: 1rem;">Caso tenha adquirido um de nossos produtos, por favor entre em contato com nosso suporte comercial para liberar sua chave.</p>
              <button onclick="window.close()" style="margin-top: 1.5rem; background-color: #E2241A; color: white; border: none; padding: 0.75rem 1.5rem; border-radius: 4px; cursor: pointer; font-weight: bold;">Fechar Janela</button>
            </div>
          </body>
        </html>
      `);
    }

    if (user.status === 'suspended') {
      return res.send(`
        <html>
          <body style="background-color: #15171B; color: #FFFFFF; font-family: sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0;">
            <div style="text-align: center; max-width: 500px; padding: 2rem; border-radius: 8px; background-color: #22252A; border: 1px solid #FF3B30;">
              <h2 style="color: #FF3B30; margin-bottom: 1rem;">Membro Suspenso</h2>
              <p>Sua assinatura foi suspensa ou cancelada pelo suporte financeiro.</p>
              <button onclick="window.close()" style="margin-top: 1.5rem; background-color: #3A3D42; color: white; border: none; padding: 0.75rem 1.5rem; border-radius: 4px; cursor: pointer; font-weight: bold;">Fechar</button>
            </div>
          </body>
        </html>
      `);
    }

    if (user.status === 'locked') {
      return res.send(`
        <html>
          <body style="background-color: #15171B; color: #FFFFFF; font-family: sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0;">
            <div style="text-align: center; max-width: 500px; padding: 2rem; border-radius: 8px; background-color: #22252A; border: 1px solid #FF3B30;">
              <h2 style="color: #FF3B30; margin-bottom: 1rem;">Conta Bloqueada</h2>
              <p>Acesso bloqueado por tentativas consecutivas incorretas de CPF.</p>
              <p style="font-size: 0.9rem; color: #6B7079;">Contate o administrador para destravar e restabelecer sua conta.</p>
              <button onclick="window.close()" style="margin-top: 1.5rem; background-color: #3A3D42; color: white; border: none; padding: 0.75rem 1.5rem; border-radius: 4px; cursor: pointer; font-weight: bold;">Fechar</button>
            </div>
          </body>
        </html>
      `);
    }

    // If sealed/verified before, enforce same Google Account sub verification
    if (user.cpf_verified === 1 && user.google_sub && user.google_sub !== googleSub) {
      return res.send(`
        <html>
          <body style="background-color: #15171B; color: #FFFFFF; font-family: sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0;">
            <div style="text-align: center; max-width: 500px; padding: 2rem; border-radius: 8px; background-color: #22252A; border: 1px solid #FF3B30;">
              <h2 style="color: #FF3B30; margin-bottom: 1rem;">Identidade Conflitante</h2>
              <p>Esta conta Google não condiz com a associação selada anteriormente para o CPF deste e-mail.</p>
              <button onclick="window.close()" style="margin-top: 1.5rem; background-color: #3A3D42; color: white; border: none; padding: 0.75rem 1.5rem; border-radius: 4px; cursor: pointer; font-weight: bold;">Fechar</button>
            </div>
          </body>
        </html>
      `);
    }

    // Authenticated! Issue session token
    const payload = {
      userId: user.id,
      email: user.email,
      cpf_verified: user.cpf_verified,
      google_sub: googleSub,
      avatar: profile.picture || `https://api.dicebear.com/7.x/identicon/svg?seed=${user.id}`
    };

    const token = signJWT(payload);
    res.setHeader('Set-Cookie', `session_token=${token}; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=${7 * 24 * 3600}`);

    // Log login audit
    db.addAuditLog(user.id, user.email, 'user.google_login', undefined, { platform: 'Google OAuth / OIDC' });

    res.send(`
      <html>
        <body>
          <script>
            if (window.opener) {
              window.opener.postMessage({ 
                type: 'OAUTH_AUTH_SUCCESS', 
                payload: { cpf_verified: ${user.cpf_verified} }
              }, '*');
              window.close();
            } else {
              window.location.href = '/';
            }
          </script>
          <p>Autenticado com sucesso! Esta janela será fechada automaticamente.</p>
        </body>
      </html>
    `);

  } catch (err) {
    console.error('OAuth Callback Failure:', err);
    res.status(500).send(`Erro na autenticação: ${(err as Error).message}`);
  }
});

// CPF Activation and Seal Route
app.post('/api/auth/verify-cpf', (req: any, res: any) => {
  const cookie = req.headers.cookie;
  const token = parseCookie(cookie, 'session_token');
  if (!token) {
    return res.status(401).json({ error: 'Nenhuma sessão autenticada encontrada' });
  }

  const payload = verifyJWT(token);
  if (!payload) {
    return res.status(401).json({ error: 'Sessão inválida' });
  }

  const user = db.getUserById(payload.userId);
  if (!user) {
    return res.status(404).json({ error: 'Membro não encontrado' });
  }

  if (user.status === 'suspended') {
    return res.status(403).json({ error: 'Sua assinatura está suspensa' });
  }

  if (user.status === 'locked' || (user.cpf_locked_until && user.cpf_locked_until > Date.now())) {
    const minsLeft = Math.ceil(((user.cpf_locked_until || 0) - Date.now()) / 60000);
    return res.status(429).json({
      error: `Dispositivo bloqueado por spam excessivo. Tente novamente após ${minsLeft} minutos.`
    });
  }

  const { cpf } = req.body;
  if (!cpf) {
    return res.status(400).json({ error: 'CPF é obrigatório.' });
  }

  const cleanCpfInput = cpf.replace(/[^\d]/g, '');

  if (!validateCPF(cleanCpfInput)) {
    return res.status(400).json({ error: 'CPF incorreto: formato inválido pelos dígitos verificadores.' });
  }

  // Compare with pre-allocated database record CPF (stored formatted or stripped)
  const dbCleanCpf = user.cpf.replace(/[^\d]/g, '');

  if (cleanCpfInput !== dbCleanCpf) {
    const newAttempts = user.cpf_attempts + 1;
    let updates: Partial<User> = { cpf_attempts: newAttempts };

    db.addAuditLog(user.id, user.email, 'user.cpf_failed_attempt', undefined, {
      attempt: newAttempts,
      entered: cpf
    });

    if (newAttempts >= 5) {
      updates.status = 'locked';
      updates.cpf_locked_until = Date.now() + 15 * 60000; // 15 minutes lockout
      db.updateUser(user.id, updates);
      db.addAuditLog(undefined, 'system', 'user.locked_bruteforce', undefined, { email: user.email });
      return res.status(423).json({
        error: 'Excesso de erros consecutivas no CPF. Conta bloqueada por 15 minutos por segurança.'
      });
    } else {
      db.updateUser(user.id, updates);
      return res.status(400).json({
        error: `CPF incorreto. Você tem mais ${5 - newAttempts} tentativa(s) antes do bloqueio.`
      });
    }
  }

  // Success matching CPF validation! Seal the google profile permanent sub id
  const updatedUser = db.updateUser(user.id, {
    cpf_verified: 1,
    status: 'active',
    google_sub: payload.google_sub,
    cpf_attempts: 0,
    cpf_locked_until: undefined,
    last_login_at: Date.now()
  });

  db.addAuditLog(user.id, user.email, 'user.cpf_verified_and_sealed', undefined, { google_sub: payload.google_sub });

  // Re-issue a full access-token with verified status of 1
  const verifiedPayload = {
    userId: updatedUser.id,
    email: updatedUser.email,
    cpf_verified: 1,
    google_sub: updatedUser.google_sub,
    avatar: payload.avatar
  };

  const newToken = signJWT(verifiedPayload);
  res.setHeader('Set-Cookie', `session_token=${newToken}; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=${7 * 24 * 3600}`);

  res.json({
    success: true,
    user: {
      id: updatedUser.id,
      email: updatedUser.email,
      full_name: updatedUser.full_name,
      role: updatedUser.role,
      status: updatedUser.status,
      cpf_verified: 1,
      avatar: payload.avatar
    }
  });
});

// Demo/Developer Instant Bypass Route
app.post('/api/auth/demo-login', (req, res) => {
  const { email } = req.body;
  if (!email) {
    return res.status(400).json({ error: 'E-mail de demonstração é necessário' });
  }

  const user = db.getUserByEmail(email);
  if (!user) {
    return res.status(404).json({ error: 'E-mail de teste não encontrado na tabela users pré-cadastrada.' });
  }

  if (user.status === 'suspended') {
    return res.status(403).json({ error: 'Este usuário teste está marcado como Suspenso.' });
  }

  if (user.status === 'locked') {
    return res.status(403).json({ error: 'Membro bloqueado por excesso de tentativas incorretas de CPF.' });
  }

  const avatarSeed = user.role === 'admin' ? 'Marcelo' : 'Tiago';
  const customPayload = {
    userId: user.id,
    email: user.email,
    cpf_verified: user.cpf_verified,
    google_sub: user.google_sub || `demo-sub-${user.id}`,
    avatar: `https://api.dicebear.com/7.x/initials/svg?seed=${avatarSeed}&backgroundColor=E2241A`
  };

  const token = signJWT(customPayload);
  res.setHeader('Set-Cookie', `session_token=${token}; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=${7 * 24 * 3600}`);

  db.addAuditLog(user.id, user.email, 'user.demo_login_bypass', undefined, { role: user.role });

  res.json({
    success: true,
    user: {
      id: user.id,
      email: user.email,
      full_name: user.full_name,
      role: user.role,
      status: user.status,
      cpf_verified: user.cpf_verified,
      avatar: customPayload.avatar
    }
  });
});

// Session Logout
app.post('/api/auth/logout', (req, res) => {
  res.setHeader('Set-Cookie', `session_token=; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=0`);
  res.json({ success: true });
});


// ==================== MEMBER / USERS CATALOG ROUTES ====================

// Retrieve products Catalog filtered and populated with access tags
app.get('/api/products', requireAuth, (req: any, res) => {
  const user = req.user as User;
  const allProducts = db.getProducts();

  // If role is admin, show everything including inactive products.
  // If user role, only show checked as visible.
  const visibleProducts = user.role === 'admin' 
    ? allProducts 
    : allProducts.filter(p => p.is_visible === 1);

  // Get active items granted for the current member
  const grantedUserProducts = db.getUserProducts(user.id);
  const grantedProductIds = new Set(grantedUserProducts.map(up => up.product_id));

  // Map each product with active tag
  const mappedProducts = visibleProducts.map(p => {
    const is_active = grantedProductIds.has(p.id);
    const relationship = grantedUserProducts.find(up => up.product_id === p.id);
    return {
      ...p,
      is_active,
      expires_at: relationship?.expires_at
    };
  });

  // Default sorting: sort order, followed by display name
  const sorted = mappedProducts.sort((a, b) => {
    return a.sort_order - b.sort_order;
  });

  res.json(sorted);
});

// Secure Redirection Router (Validates permission strictly Server-Side)
app.get('/api/products/:id/go', requireAuth, (req: any, res) => {
  const user = req.user as User;
  const productId = req.params.id;

  const product = db.getProductById(productId);
  if (!product) {
    return res.status(404).json({ error: 'Produto não existente.' });
  }

  // Query user_products from D1 DB level
  const userProducts = db.getUserProducts(user.id);
  const enjoysAccess = userProducts.some(up => up.product_id === productId);

  // If user is Admin, they get instant bypass too for testing flows
  const granted = enjoysAccess || user.role === 'admin';

  const actionLog = granted ? 'product.access_granted' : 'product.redirect_to_purchase';
  db.addAuditLog(user.id, user.email, actionLog, product.display_name, { productId });

  if (granted) {
    res.json({ redirectUrl: product.access_url, active: true });
  } else {
    res.json({ redirectUrl: product.purchase_url, active: false });
  }
});


// ==================== PANEL ADMINISTRATIVO RUTAS (ADMINS ONLY) ====================

// List users catalog
app.get('/api/admin/users', requireAuth, requireAdmin, (req, res) => {
  const users = db.getUsers();
  // Include which product IDs each user enjoys
  const usersWithGrantedProducts = users.map(u => {
    const grants = db.getUserProducts(u.id);
    return {
      ...u,
      grantedProductIds: grants.map(g => g.product_id)
    };
  });
  res.json(usersWithGrantedProducts);
});

// Create User
app.post('/api/admin/users', requireAuth, requireAdmin, (req: any, res) => {
  const { email, cpf, full_name, role, status, grantedProductIds } = req.body;

  if (!email || !cpf || !full_name) {
    return res.status(400).json({ error: 'E-mail, CPF e Nome são campos obrigatórios.' });
  }

  // Validate unique email
  if (db.getUserByEmail(email)) {
    return res.status(400).json({ error: 'Este e-mail já está cadastrado.' });
  }

  // Validate unique CPF algorithm list
  const cleanCpf = cpf.replace(/[^\d]/g, '');
  if (!validateCPF(cleanCpf)) {
    return res.status(400).json({ error: 'Algoritmo de CPF inválido. Insira um número válido.' });
  }

  const matchesCpf = db.getUsers().some(u => u.cpf.replace(/[^\d]/g, '') === cleanCpf);
  if (matchesCpf) {
    return res.status(400).json({ error: 'Este CPF já está sendo utilizado por outro usuário.' });
  }

  const user = db.createUser({
    email: email.toLowerCase().trim(),
    cpf,
    cpf_verified: 0, // Pending first time matching
    full_name,
    role: role || 'user',
    status: status || 'pending'
  });

  // Assign batch items check
  if (Array.isArray(grantedProductIds)) {
    db.setUserProducts(user.id, grantedProductIds, req.user.id);
  }

  db.addAuditLog(req.user.id, req.user.email, 'admin.user_created', user.full_name, { email: user.email });

  res.json({ user, success: true });
});

// Update User info and checks
app.put('/api/admin/users/:id', requireAuth, requireAdmin, (req: any, res) => {
  const userId = req.params.id;
  const { email, cpf, full_name, role, status, grantedProductIds } = req.body;

  const targetUser = db.getUserById(userId);
  if (!targetUser) {
    return res.status(404).json({ error: 'Usuário não localizado.' });
  }

  // Anti drop safeguard
  if (userId === req.user.id && role === 'user') {
    return res.status(400).json({ error: 'Você não pode rebaixar a si mesmo.' });
  }

  // If email updated, enforce uniqueness check
  if (email && email.toLowerCase().trim() !== targetUser.email.toLowerCase().trim()) {
    if (db.getUserByEmail(email)) {
      return res.status(400).json({ error: 'E-mail em uso por outro membro.' });
    }
  }

  // If CPF updated, validate CPF
  if (cpf && cpf !== targetUser.cpf) {
    const cleanCpf = cpf.replace(/[^\d]/g, '');
    if (!validateCPF(cleanCpf)) {
      return res.status(400).json({ error: 'CPF inválido.' });
    }
    const matchesCpf = db.getUsers().some(u => u.id !== userId && u.cpf.replace(/[^\d]/g, '') === cleanCpf);
    if (matchesCpf) {
      return res.status(400).json({ error: 'CPF já utilizado.' });
    }
  }

  const updates: Partial<User> = {};
  if (email) updates.email = email.toLowerCase().trim();
  if (cpf) {
    updates.cpf = cpf;
    // If CPF was updated, reset verification so they must check it again
    updates.cpf_verified = 0;
    updates.google_sub = undefined;
  }
  if (full_name) updates.full_name = full_name;
  if (role) updates.role = role;
  if (status) updates.status = status;

  const updated = db.updateUser(userId, updates);

  // Sync checkboxes batch
  if (Array.isArray(grantedProductIds)) {
    db.setUserProducts(userId, grantedProductIds, req.user.id);
  }

  db.addAuditLog(req.user.id, req.user.email, 'admin.user_updated', updated.full_name, { id: userId });

  res.json({ user: updated, success: true });
});

// Delete User check
app.delete('/api/admin/users/:id', requireAuth, requireAdmin, (req: any, res) => {
  const userId = req.params.id;
  if (userId === req.user.id) {
    return res.status(400).json({ error: 'Você não pode auto-excluir seu próprio usuário admin.' });
  }

  const target = db.getUserById(userId);
  if (!target) {
    return res.status(404).json({ error: 'Membro não encontrado para deleção.' });
  }

  db.deleteUser(userId);
  db.addAuditLog(req.user.id, req.user.email, 'admin.user_deleted', target.full_name, { email: target.email });
  res.json({ success: true });
});

// Unlock blocked CPF user
app.post('/api/admin/users/:id/unlock', requireAuth, requireAdmin, (req: any, res) => {
  const userId = req.params.id;
  const targetUser = db.getUserById(userId);
  if (!targetUser) {
    return res.status(404).json({ error: 'Usuário não localizado.' });
  }

  const updated = db.updateUser(userId, {
    status: 'pending', // Restore back to verification
    cpf_attempts: 0,
    cpf_locked_until: undefined
  });

  db.addAuditLog(req.user.id, req.user.email, 'admin.user_unlocked', updated.full_name, { email: updated.email });
  res.json({ success: true, user: updated });
});

// Reset Google identity seal
app.post('/api/admin/users/:id/reset-seal', requireAuth, requireAdmin, (req: any, res) => {
  const userId = req.params.id;
  const targetUser = db.getUserById(userId);
  if (!targetUser) {
    return res.status(404).json({ error: 'Usuário não localizado.' });
  }

  const updated = db.updateUser(userId, {
    cpf_verified: 0,
    google_sub: undefined,
    status: 'pending'
  });

  db.addAuditLog(req.user.id, req.user.email, 'admin.user_seal_reset', targetUser.full_name, { email: targetUser.email });
  res.json({ success: true, user: updated });
});

// List products
app.get('/api/admin/products', requireAuth, requireAdmin, (req, res) => {
  res.json(db.getProducts().sort((a, b) => a.sort_order - b.sort_order));
});

// Create product
app.post('/api/admin/products', requireAuth, requireAdmin, (req: any, res) => {
  let { display_name, description, access_url, purchase_url, image_url, sort_order, is_visible } = req.body;

  if (!display_name || !access_url || !purchase_url) {
    return res.status(400).json({ error: 'Preencha os dados de nome, link de acesso e link de compra.' });
  }

  // Normalize Google Drive images format if any
  let normalizedImage = image_url || 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?q=80&w=600';
  if (image_url && image_url.includes('drive.google.com')) {
    // Extract ID (either file/d/ID/view or id=ID)
    const matchesId = image_url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/) || image_url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (matchesId && matchesId[1]) {
      normalizedImage = `https://drive.google.com/thumbnail?id=${matchesId[1]}&sz=w1000`;
    }
  }

  const prod = db.createProduct({
    display_name,
    description: description || '',
    access_url,
    purchase_url,
    image_url: normalizedImage,
    sort_order: typeof sort_order === 'number' ? sort_order : 10,
    is_visible: is_visible || 1
  });

  db.addAuditLog(req.user.id, req.user.email, 'admin.product_created', prod.display_name, { id: prod.id });
  res.json({ success: true, product: prod });
});

// Update product
app.put('/api/admin/products/:id', requireAuth, requireAdmin, (req: any, res) => {
  const prodId = req.params.id;
  const { display_name, description, access_url, purchase_url, image_url, sort_order, is_visible } = req.body;

  const targetProd = db.getProductById(prodId);
  if (!targetProd) {
    return res.status(404).json({ error: 'Produto não existente.' });
  }

  // Normalize Drive image if provided
  let normalizedImage = image_url;
  if (image_url && image_url.includes('drive.google.com')) {
    const matchesId = image_url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/) || image_url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (matchesId && matchesId[1]) {
      normalizedImage = `https://drive.google.com/thumbnail?id=${matchesId[1]}&sz=w1000`;
    }
  }

  const updates: Partial<Product> = {};
  if (display_name) updates.display_name = display_name;
  if (description !== undefined) updates.description = description;
  if (access_url) updates.access_url = access_url;
  if (purchase_url) updates.purchase_url = purchase_url;
  if (normalizedImage) updates.image_url = normalizedImage;
  if (typeof sort_order === 'number') updates.sort_order = sort_order;
  if (typeof is_visible === 'number') updates.is_visible = is_visible;

  const updated = db.updateProduct(prodId, updates);
  db.addAuditLog(req.user.id, req.user.email, 'admin.product_updated', updated.display_name, { id: prodId });
  res.json({ success: true, product: updated });
});

// Delete product
app.delete('/api/admin/products/:id', requireAuth, requireAdmin, (req: any, res) => {
  const prodId = req.params.id;
  const target = db.getProductById(prodId);
  if (!target) {
    return res.status(404).json({ error: 'Produto não existente.' });
  }

  db.deleteProduct(prodId);
  db.addAuditLog(req.user.id, req.user.email, 'admin.product_deleted', target.display_name, { id: prodId });
  res.json({ success: true });
});

// Retrieve system logs
app.get('/api/admin/logs', requireAuth, requireAdmin, (req, res) => {
  res.json(db.getAuditLogs());
});

// Retrieve Cloudflare D1 Integration Status
app.get('/api/admin/d1-status', requireAuth, requireAdmin, (req, res) => {
  res.json(db.getD1Status());
});

// Force Cloudflare D1 Sync / Bootstrap Retry
app.post('/api/admin/d1-sync', requireAuth, requireAdmin, async (req, res) => {
  try {
    const status = await db.forceRetryD1Sync();
    res.json(status);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || String(err) });
  }
});


// ==================== FRONT-END SERVING AND VITE INTERMEDIARY ====================

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FVS Digital Advisor running at custom port http://localhost:${PORT}`);
  });
}

startServer();
