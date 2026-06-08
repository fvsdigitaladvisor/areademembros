/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'fs';
import path from 'path';
import { User, Product, UserProduct, AuditLog } from '../src/types';

// Load dotenv to ensure env variables are available in this file as well
import 'dotenv/config';

const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID;
const API_TOKEN = process.env.CLOUDFLARE_API_TOKEN;
const DATABASE_ID = process.env.CLOUDFLARE_D1_DATABASE_ID;

let lastD1Error: string | null = null;
let lastBootstrapSuccess: boolean | null = null;

export function isD1Configured(): boolean {
  return !!(ACCOUNT_ID && API_TOKEN && DATABASE_ID && 
            ACCOUNT_ID !== 'YOUR_CLOUDFLARE_ACCOUNT_ID' && 
            API_TOKEN !== 'YOUR_CLOUDFLARE_API_TOKEN' && 
            DATABASE_ID !== 'YOUR_CLOUDFLARE_D1_DATABASE_UUID' &&
            !ACCOUNT_ID.includes('YOUR_') &&
            !API_TOKEN.includes('YOUR_') &&
            !DATABASE_ID.includes('YOUR_'));
}

export function getD1Status() {
  return {
    configured: isD1Configured(),
    hasAccountId: !!ACCOUNT_ID && ACCOUNT_ID !== 'YOUR_CLOUDFLARE_ACCOUNT_ID',
    hasApiToken: !!API_TOKEN && API_TOKEN !== 'YOUR_CLOUDFLARE_API_TOKEN',
    hasDatabaseId: !!DATABASE_ID && DATABASE_ID !== 'YOUR_CLOUDFLARE_D1_DATABASE_UUID',
    lastError: lastD1Error,
    lastBootstrapSuccess,
    accountId: ACCOUNT_ID ? `${ACCOUNT_ID.substring(0, 4)}...${ACCOUNT_ID.substring(ACCOUNT_ID.length - 4)}` : null,
    databaseId: DATABASE_ID ? `${DATABASE_ID.substring(0, 4)}...${DATABASE_ID.substring(DATABASE_ID.length - 4)}` : null
  };
}

/**
 * Executes a single SQL query in Cloudflare D1 using the REST API.
 */
export async function queryD1<T = any>(sql: string, params: any[] = []): Promise<T[]> {
  if (!isD1Configured()) {
    throw new Error('Cloudflare D1 credentials are not fully or properly configured.');
  }

  const url = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/d1/database/${DATABASE_ID}/query`;
  
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${API_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sql,
        params,
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`D1 HTTP Error ${response.status}: ${text}`);
    }

    const json = await response.json() as any;
    if (!json.success) {
      throw new Error(`D1 API Error: ${JSON.stringify(json.errors)}`);
    }

    const statementResult = json.result?.[0];
    if (!statementResult) {
      return [];
    }

    if (!statementResult.success) {
      throw new Error(`D1 Execution Error: ${JSON.stringify(statementResult.errors)}`);
    }

    // Reset error log upon successful query
    lastD1Error = null;
    return (statementResult.results || []) as T[];
  } catch (error: any) {
    lastD1Error = error.message || String(error);
    console.error(`[D1 Query Failure] SQL: "${sql}"`, error);
    throw error;
  }
}

/**
 * Parse raw SQL file content into individual execute-ready statements.
 */
function parseSqlStatements(rawSql: string): string[] {
  const lines = rawSql.split('\n')
    .map(line => line.trim())
    .filter(line => !line.startsWith('--') && line.length > 0);
  
  const joined = lines.join(' ');
  const statements = joined.split(';')
    .map(stmt => stmt.trim())
    .filter(stmt => stmt.length > 0);
  
  return statements;
}

/**
 * Check if tables exist in Cloudflare D1 and initialize them using schema.sql if they don't.
 */
export async function bootstrapD1SchemaIfNeeded(): Promise<boolean> {
  if (!isD1Configured()) {
    console.log('[D1] Skipping schema bootstrap: Cloudflare D1 not configured.');
    lastBootstrapSuccess = false;
    return false;
  }

  console.log('[D1] Checking connection and tables existence in Cloudflare...');
  try {
    // Check if the required tables exist. SQLite sqlite_master query.
    const checkTableSql = "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('users', 'products', 'user_products', 'audit_logs');";
    const tables = await queryD1(checkTableSql);

    if (tables.length === 4) {
      console.log('[D1] Database schema already bootstrapped in Cloudflare D1 with all 4 required tables.');
      lastBootstrapSuccess = true;
      lastD1Error = null;
      return true;
    }

    console.log(`[D1] Only ${tables.length}/4 tables found. Bootstrapping schema from schema.sql...`);
    const schemaPath = path.join(process.cwd(), 'server', 'schema.sql');
    if (!fs.existsSync(schemaPath)) {
      console.error(`[D1] schema.sql not found at ${schemaPath}`);
      lastBootstrapSuccess = false;
      lastD1Error = 'schema.sql file not found on dev container filesystem.';
      return false;
    }

    const schemaRaw = fs.readFileSync(schemaPath, 'utf8');
    const statements = parseSqlStatements(schemaRaw);

    console.log(`[D1] Executing ${statements.length} schema queries on D1 database...`);
    for (const stmt of statements) {
      await queryD1(stmt);
    }

    console.log('[D1] Cloudflare D1 database successfully initialized with Technical Schema!');
    lastBootstrapSuccess = true;
    lastD1Error = null;
    return true;
  } catch (err: any) {
    lastBootstrapSuccess = false;
    lastD1Error = err?.message || String(err);
    console.error('[D1] Failed to bootstrap remote Cloudflare D1 database:', err);
    return false;
  }
}

/**
 * Pull all remote data from D1 database.
 */
export async function pullAllDataFromD1(): Promise<{
  users: User[];
  products: Product[];
  user_products: UserProduct[];
  audit_logs: AuditLog[];
} | null> {
  if (!isD1Configured()) return null;

  try {
    console.log('[D1] Pulling fresh data from Cloudflare D1...');
    const users = await queryD1<User>('SELECT * FROM users');
    const products = await queryD1<Product>('SELECT * FROM products');
    const userProducts = await queryD1<UserProduct>('SELECT * FROM user_products');
    const auditLogs = await queryD1<AuditLog>('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 500');

    // Parse verified status in SQLite format (since D1 represents boolean/integers as numbers)
    const normalizedUsers = users.map(u => ({
      ...u,
      cpf_verified: Number(u.cpf_verified) as 0 | 1,
      cpf_attempts: Number(u.cpf_attempts || 0),
      cpf_locked_until: u.cpf_locked_until ? Number(u.cpf_locked_until) : undefined,
      created_at: Number(u.created_at),
      last_login_at: u.last_login_at ? Number(u.last_login_at) : undefined
    }));

    const normalizedProducts = products.map(p => ({
      ...p,
      sort_order: Number(p.sort_order),
      is_visible: Number(p.is_visible) as 0 | 1,
      created_at: Number(p.created_at),
      updated_at: Number(p.updated_at)
    }));

    const normalizedUserProducts = userProducts.map(up => ({
      ...up,
      granted_at: Number(up.granted_at),
      expires_at: up.expires_at ? Number(up.expires_at) : undefined
    }));

    const normalizedAuditLogs = auditLogs.map(log => ({
      ...log,
      created_at: Number(log.created_at)
    }));

    console.log(`[D1] Pulled ${normalizedUsers.length} users, ${normalizedProducts.length} products, ${normalizedUserProducts.length} grants, ${normalizedAuditLogs.length} logs.`);
    return {
      users: normalizedUsers,
      products: normalizedProducts,
      user_products: normalizedUserProducts,
      audit_logs: normalizedAuditLogs
    };
  } catch (err) {
    console.error('[D1] Failed to pull data from Cloudflare D1:', err);
    return null;
  }
}

/**
 * SQL Actions to sync mutations synchronously cached to disk/memory up to D1 Cloud
 */

export async function d1UpsertUser(user: User) {
  if (!isD1Configured()) return;
  const sql = `
    INSERT INTO users (id, email, cpf, cpf_verified, full_name, role, status, google_sub, avatar, cpf_attempts, cpf_locked_until, created_at, last_login_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      email = excluded.email,
      cpf = excluded.cpf,
      cpf_verified = excluded.cpf_verified,
      full_name = excluded.full_name,
      role = excluded.role,
      status = excluded.status,
      google_sub = excluded.google_sub,
      avatar = excluded.avatar,
      cpf_attempts = excluded.cpf_attempts,
      cpf_locked_until = excluded.cpf_locked_until,
      last_login_at = excluded.last_login_at;
  `;
  try {
    await queryD1(sql, [
      user.id,
      user.email,
      user.cpf,
      user.cpf_verified ? 1 : 0,
      user.full_name,
      user.role,
      user.status,
      user.google_sub || null,
      user.avatar || null,
      user.cpf_attempts || 0,
      user.cpf_locked_until || null,
      user.created_at,
      user.last_login_at || null
    ]);
  } catch (err) {
    console.error(`[D1 Sync Error] Failed to upsert user ${user.id}:`, err);
  }
}

export async function d1DeleteUser(userId: string) {
  if (!isD1Configured()) return;
  try {
    await queryD1('DELETE FROM users WHERE id = ?', [userId]);
    await queryD1('DELETE FROM user_products WHERE user_id = ?', [userId]);
  } catch (err) {
    console.error(`[D1 Sync Error] Failed to delete user ${userId}:`, err);
  }
}

export async function d1UpsertProduct(prod: Product) {
  if (!isD1Configured()) return;
  const sql = `
    INSERT INTO products (id, display_name, description, access_url, purchase_url, image_url, sort_order, is_visible, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      display_name = excluded.display_name,
      description = excluded.description,
      access_url = excluded.access_url,
      purchase_url = excluded.purchase_url,
      image_url = excluded.image_url,
      sort_order = excluded.sort_order,
      is_visible = excluded.is_visible,
      updated_at = excluded.updated_at;
  `;
  try {
    await queryD1(sql, [
      prod.id,
      prod.display_name,
      prod.description || '',
      prod.access_url,
      prod.purchase_url,
      prod.image_url,
      prod.sort_order,
      prod.is_visible ? 1 : 0,
      prod.created_at,
      prod.updated_at
    ]);
  } catch (err) {
    console.error(`[D1 Sync Error] Failed to upsert product ${prod.id}:`, err);
  }
}

export async function d1DeleteProduct(productId: string) {
  if (!isD1Configured()) return;
  try {
    await queryD1('DELETE FROM products WHERE id = ?', [productId]);
    await queryD1('DELETE FROM user_products WHERE product_id = ?', [productId]);
  } catch (err) {
    console.error(`[D1 Sync Error] Failed to delete product ${productId}:`, err);
  }
}

export async function d1SetUserProducts(userId: string, productIds: string[], grantedBy: string) {
  if (!isD1Configured()) return;
  try {
    // Delete existing
    await queryD1('DELETE FROM user_products WHERE user_id = ?', [userId]);
    // Insert new ones
    for (const prodId of productIds) {
      await queryD1(
        'INSERT INTO user_products (user_id, product_id, granted_at, granted_by) VALUES (?, ?, ?, ?)',
        [userId, prodId, Date.now(), grantedBy]
      );
    }
  } catch (err) {
    console.error(`[D1 Sync Error] Failed to set user products for ${userId}:`, err);
  }
}

export async function d1AddAuditLog(log: AuditLog) {
  if (!isD1Configured()) return;
  const sql = `
    INSERT INTO audit_logs (id, actor_id, actor_email, action, target, metadata, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `;
  try {
    await queryD1(sql, [
      log.id,
      log.actor_id || null,
      log.actor_email || null,
      log.action,
      log.target || null,
      log.metadata || null,
      log.created_at
    ]);
  } catch (err) {
    console.error('[D1 Sync Error] Failed to append audit log:', err);
  }
}
