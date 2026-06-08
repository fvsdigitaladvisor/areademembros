/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type UserRole = 'admin' | 'user';
export type UserStatus = 'pending' | 'active' | 'suspended' | 'locked';

export interface User {
  id: string;
  email: string;
  cpf: string; // CPF is stored normalized, displayed masked
  cpf_verified: number; // 0 = awaiting first access, 1 = verified/sealed
  full_name: string;
  role: UserRole;
  status: UserStatus;
  google_sub?: string;
  avatar?: string;
  cpf_attempts: number;
  cpf_locked_until?: number; // epoch ms
  created_at: number; // epoch ms
  last_login_at?: number; // epoch ms
}

export interface Product {
  id: string;
  display_name: string;
  access_url: string;
  purchase_url: string;
  image_url: string;
  description: string;
  sort_order: number;
  is_visible: number; // 0 = hidden, 1 = visible
  created_at: number;
  updated_at: number;
  // Computed client-side helper fields
  is_active?: boolean; // True if current user is active for this product
  expires_at?: number; // Expiry timestamp for the user's access
}

export interface UserProduct {
  user_id: string;
  product_id: string;
  granted_at: number;
  granted_by?: string;
  expires_at?: number; // optional Unix timestamp expiration
}

export interface AuditLog {
  id: string;
  actor_id?: string;
  actor_email?: string;
  action: string;
  target?: string;
  metadata?: string; // JSON string
  created_at: number;
}

export interface AuthState {
  user: User | null;
  loading: boolean;
  needsCpfVerification?: boolean;
}
