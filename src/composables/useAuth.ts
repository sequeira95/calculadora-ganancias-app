// src/composables/useAuth.ts

import { ref, computed } from 'vue';

export type BusinessRole = 'owner' | 'seller' | 'viewer';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

export interface AuthBusiness {
  business_id: string;
  business_name: string;
  plan: string;
  role: BusinessRole;
}

export interface AuthSession {
  token: string;
  user: AuthUser;
  businesses: AuthBusiness[];
  activeBusinessId: string | null;
}

export interface BusinessMember {
  user_id: string;
  name: string;
  email: string;
  role: BusinessRole;
  created_at: number;
}

const AUTH_STORAGE_KEY = 'app-cloud-auth-session-v1';

function loadSession(): AuthSession | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthSession;
  } catch {
    return null;
  }
}

const sessionState = ref<AuthSession | null>(loadSession());

function persistSession(next: AuthSession | null) {
  sessionState.value = next;
  if (typeof localStorage === 'undefined') return;
  if (next) {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(next));
  } else {
    localStorage.removeItem(AUTH_STORAGE_KEY);
  }
}

const DEFAULT_API_BASE_URL = 'https://calculadora-ganancias-api.ricardosequeira4.workers.dev';

export function getApiBaseUrl(): string {
  const envUrl = (import.meta as unknown as { env?: { VITE_API_BASE_URL?: string } }).env
    ?.VITE_API_BASE_URL;
  const endpoint = envUrl?.trim() || DEFAULT_API_BASE_URL;
  return endpoint.replace(/\/+$/, '');
}

export function getAuthSession(): AuthSession | null {
  return sessionState.value;
}

export function clearAuthSession(): void {
  persistSession(null);
}

export function useAuth() {
  const isAuthenticated = computed(() => !!sessionState.value?.token);

  const activeBusiness = computed<AuthBusiness | null>(() => {
    const sess = sessionState.value;
    if (!sess || sess.businesses.length === 0) return null;
    return (
      sess.businesses.find((b) => b.business_id === sess.activeBusinessId) ??
      sess.businesses[0] ??
      null
    );
  });

  // En modo local (sin iniciar sesión) o cuando es Dueño/Contador, ve costos y ganancias.
  // Si inició sesión con rol 'seller' (Vendedor), se ocultan costos y ganancias internas.
  const activeRole = computed<BusinessRole | 'local'>(() => {
    if (!sessionState.value) return 'local';
    return activeBusiness.value?.role ?? 'owner';
  });

  const canViewCostsAndProfits = computed(() => activeRole.value !== 'seller');
  const canManageTeam = computed(() => activeRole.value === 'owner');
  const canModifyData = computed(() => activeRole.value !== 'viewer');

  function setActiveBusiness(businessId: string) {
    if (!sessionState.value) return;
    persistSession({
      ...sessionState.value,
      activeBusinessId: businessId,
    });
  }

  async function register(payload: {
    name: string;
    email: string;
    password: string;
    businessName?: string;
    inviteCode?: string;
  }): Promise<AuthSession> {
    const base = getApiBaseUrl();
    if (!base) {
      throw new Error('Configura primero la URL de tu Servidor Cloudflare en Configuración.');
    }

    const res = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = (await res.json()) as AuthSession & { error?: string };
    if (!res.ok) {
      throw new Error(data.error || 'No se pudo completar el registro.');
    }

    persistSession(data);
    return data;
  }

  async function login(payload: { email: string; password: string }): Promise<AuthSession> {
    const base = getApiBaseUrl();
    if (!base) {
      throw new Error('Configura primero la URL de tu Servidor Cloudflare en Configuración.');
    }

    const res = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = (await res.json()) as AuthSession & { error?: string };
    if (!res.ok) {
      throw new Error(data.error || 'Credenciales incorrectas.');
    }

    persistSession(data);
    return data;
  }

  function logout() {
    persistSession(null);
  }

  async function fetchMembers(businessId: string): Promise<BusinessMember[]> {
    const base = getApiBaseUrl();
    const token = sessionState.value?.token;
    if (!base || !token) return [];

    const res = await fetch(
      `${base}/api/business/members?businessId=${encodeURIComponent(businessId)}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    const data = (await res.json()) as { members?: BusinessMember[]; error?: string };
    if (!res.ok) throw new Error(data.error || 'Error al cargar miembros.');
    return data.members || [];
  }

  async function createInvite(
    businessId: string,
    role: 'seller' | 'viewer',
  ): Promise<{ code: string; role: string; expiresAt: number }> {
    const base = getApiBaseUrl();
    const token = sessionState.value?.token;
    if (!base || !token) throw new Error('Sesión no activa.');

    const res = await fetch(`${base}/api/business/invites`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ businessId, role }),
    });
    const data = (await res.json()) as {
      code?: string;
      role?: string;
      expiresAt?: number;
      error?: string;
    };
    if (!res.ok || !data.code) throw new Error(data.error || 'Error al generar invitación.');
    return {
      code: data.code,
      role: data.role || role,
      expiresAt: data.expiresAt || Date.now(),
    };
  }

  async function removeMember(businessId: string, userId: string): Promise<void> {
    const base = getApiBaseUrl();
    const token = sessionState.value?.token;
    if (!base || !token) throw new Error('Sesión no activa.');

    const res = await fetch(
      `${base}/api/business/members/${encodeURIComponent(userId)}?businessId=${encodeURIComponent(businessId)}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      },
    );
    if (!res.ok) {
      const data = (await res.json()) as { error?: string };
      throw new Error(data.error || 'Error al remover miembro.');
    }
  }

  return {
    session: sessionState,
    isAuthenticated,
    activeBusiness,
    activeRole,
    canViewCostsAndProfits,
    canManageTeam,
    canModifyData,
    setActiveBusiness,
    register,
    login,
    logout,
    fetchMembers,
    createInvite,
    removeMember,
  };
}
