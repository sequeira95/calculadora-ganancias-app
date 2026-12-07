// src/utils/cloudSyncService.ts

import { db } from 'src/utils/db';
import type {
  CashClosing,
  Customer,
  Expense,
  Product,
  Sale,
  Transaction,
} from 'src/types/models';
import { clearAuthSession, getApiBaseUrl, getAuthSession } from 'src/composables/useAuth';
import { getActiveSettings } from 'src/composables/useSettings';

const LAST_SYNC_STORAGE_KEY = 'app-cloud-last-sync-at';
const MIGRATED_BUSINESSES_KEY = 'app-cloud-migrated-businesses';

export type SyncEntityType =
  | 'product'
  | 'expense'
  | 'transaction'
  | 'sale'
  | 'customer'
  | 'cash_closing';

export interface LocalDataSummary {
  products: number;
  expenses: number;
  transactions: number;
  sales: number;
  customers: number;
  cashClosings: number;
  total: number;
}

export interface SyncChangeItem {
  entityType: SyncEntityType;
  recordId: string;
  payload: Record<string, unknown>;
  updatedAt: number;
  deleted?: boolean;
}

export interface SyncResult {
  pushed: number;
  pulled: number;
  serverTime: number;
}

export function getLastSyncedAt(businessId: string): number {
  if (typeof localStorage === 'undefined') return 0;
  try {
    const raw = localStorage.getItem(`${LAST_SYNC_STORAGE_KEY}:${businessId}`);
    return Number(raw || 0) || 0;
  } catch {
    return 0;
  }
}

function setLastSyncedAt(businessId: string, ts: number) {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(`${LAST_SYNC_STORAGE_KEY}:${businessId}`, String(ts));
}

export function isBusinessMigrated(businessId: string): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    const raw = localStorage.getItem(MIGRATED_BUSINESSES_KEY);
    if (!raw) return false;
    const list = JSON.parse(raw) as string[];
    return list.includes(businessId);
  } catch {
    return false;
  }
}

export function markBusinessMigrated(businessId: string) {
  if (typeof localStorage === 'undefined') return;
  try {
    const raw = localStorage.getItem(MIGRATED_BUSINESSES_KEY);
    const list = raw ? (JSON.parse(raw) as string[]) : [];
    if (!list.includes(businessId)) {
      list.push(businessId);
      localStorage.setItem(MIGRATED_BUSINESSES_KEY, JSON.stringify(list));
    }
  } catch {
    localStorage.setItem(MIGRATED_BUSINESSES_KEY, JSON.stringify([businessId]));
  }
}

export async function getLocalDataSummary(): Promise<LocalDataSummary> {
  const [products, expenses, transactions, sales, customers, cashClosings] = await Promise.all([
    db.products.count(),
    db.expenses.count(),
    db.transactions.count(),
    db.sales.count(),
    db.customers.count(),
    db.cashClosings.count(),
  ]);

  return {
    products,
    expenses,
    transactions,
    sales,
    customers,
    cashClosings,
    total: products + expenses + transactions + sales + customers + cashClosings,
  };
}

async function collectLocalChangesSince(sinceTs: number): Promise<SyncChangeItem[]> {
  const [products, expenses, transactions, sales, customers, cashClosings] = await Promise.all([
    db.products.toArray(),
    db.expenses.toArray(),
    db.transactions.toArray(),
    db.sales.toArray(),
    db.customers.toArray(),
    db.cashClosings.toArray(),
  ]);

  const changes: SyncChangeItem[] = [];
  const fallbackTs = Date.now();

  const pushIfModified = <T extends { id?: number; updatedAt?: number }>(
    entityType: SyncEntityType,
    rows: T[],
  ) => {
    for (const row of rows) {
      if (row.id === undefined) continue;
      const updatedAt = row.updatedAt ?? fallbackTs;
      if (sinceTs === 0 || updatedAt > sinceTs) {
        changes.push({
          entityType,
          recordId: String(row.id),
          payload: row as unknown as Record<string, unknown>,
          updatedAt,
        });
      }
    }
  };

  pushIfModified('product', products);
  pushIfModified('expense', expenses);
  pushIfModified('transaction', transactions);
  pushIfModified('sale', sales);
  pushIfModified('customer', customers);
  pushIfModified('cash_closing', cashClosings);

  return changes;
}

interface RemoteSyncRow {
  entity_type: SyncEntityType;
  record_id: string;
  payload_json: string;
  updated_at: number;
  deleted: number;
}

async function applyRemoteChanges(rows: RemoteSyncRow[]): Promise<number> {
  if (rows.length === 0) return 0;

  await db.transaction(
    'rw',
    [db.products, db.expenses, db.transactions, db.sales, db.customers, db.cashClosings],
    async () => {
      for (const row of rows) {
        const numericId = parseInt(row.record_id, 10);
        if (Number.isNaN(numericId)) continue;

        if (row.deleted === 1) {
          if (row.entity_type === 'product') await db.products.delete(numericId);
          else if (row.entity_type === 'expense') await db.expenses.delete(numericId);
          else if (row.entity_type === 'transaction') await db.transactions.delete(numericId);
          else if (row.entity_type === 'sale') await db.sales.delete(numericId);
          else if (row.entity_type === 'customer') await db.customers.delete(numericId);
          else if (row.entity_type === 'cash_closing') await db.cashClosings.delete(numericId);
          continue;
        }

        const payload = JSON.parse(row.payload_json) as Record<string, unknown>;

        if (row.entity_type === 'product') {
          await db.products.put(payload as unknown as Product);
        } else if (row.entity_type === 'expense') {
          await db.expenses.put(payload as unknown as Expense);
        } else if (row.entity_type === 'transaction') {
          await db.transactions.put(payload as unknown as Transaction);
        } else if (row.entity_type === 'sale') {
          await db.sales.put(payload as unknown as Sale);
        } else if (row.entity_type === 'customer') {
          await db.customers.put(payload as unknown as Customer);
        } else if (row.entity_type === 'cash_closing') {
          await db.cashClosings.put(payload as unknown as CashClosing);
        }
      }
    },
  );

  return rows.length;
}

/**
 * Sincronización incremental (Delta Sync) bidireccional.
 * Solo envía y descarga registros modificados desde la última sincronización para ahorrar megas.
 */
export async function syncWithCloud(options: { forceFullPush?: boolean } = {}): Promise<SyncResult> {
  const session = getAuthSession();
  const baseUrl = getApiBaseUrl();
  const businessId = session?.activeBusinessId;

  if (!session?.token || !baseUrl || !businessId) {
    throw new Error('Inicia sesión y configura el servidor Cloudflare para sincronizar.');
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('Sin conexión a internet. Los cambios siguen guardados en tu dispositivo.');
  }

  const settings = getActiveSettings();
  if (settings.wifiOnlySync && typeof navigator !== 'undefined') {
    const conn = (navigator as unknown as { connection?: { type?: string } }).connection;
    // En Android WebView conn.type puede venir como 'unknown' incluso estando en Wi-Fi;
    // solo bloquear si reporta explícitamente red celular.
    if (conn?.type === 'cellular' && !options.forceFullPush) {
      throw new Error('Modo Solo Wi-Fi activo: conéctate a Wi-Fi para sincronizar.');
    }
  }

  const lastSync = getLastSyncedAt(businessId);
  const localChanges = await collectLocalChangesSince(options.forceFullPush ? 0 : lastSync);

  let pushed = 0;
  if (localChanges.length > 0) {
    // Enviar en lotes de 200 para mantener payloads ligeros
    const batchSize = 200;
    for (let i = 0; i < localChanges.length; i += batchSize) {
      const slice = localChanges.slice(i, i + batchSize);
      const pushRes = await fetch(`${baseUrl}/api/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ businessId, changes: slice }),
      });

      const pushData = (await pushRes.json()) as { applied?: number; error?: string };
      if (!pushRes.ok) {
        if ((pushRes.status === 401 || pushRes.status === 403) && isInvitedMember(session, businessId)) {
          await clearAllLocalBusinessData(businessId);
          clearAuthSession();
          throw new Error(
            'Tu acceso a esta organización fue revocado. Se limpiaron los datos locales por seguridad.',
          );
        }
        throw new Error(pushData.error || 'Error subiendo cambios a la nube.');
      }
      pushed += pushData.applied || slice.length;
    }
  }

  let pulled = 0;
  let serverTime = Date.now();
  let cursorSince = lastSync;
  let afterType = '';
  let afterId = '';
  let hasMore = true;
  let pageCount = 0;

  while (hasMore && pageCount < 100) {
    pageCount++;
    const params = new URLSearchParams({
      businessId,
      since: String(cursorSince),
      limit: '500',
    });
    if (afterType && afterId) {
      params.set('afterType', afterType);
      params.set('afterId', afterId);
    }

    const pullRes = await fetch(`${baseUrl}/api/sync?${params.toString()}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${session.token}` },
    });
    const pullData = (await pullRes.json()) as {
      changes?: RemoteSyncRow[];
      serverTime?: number;
      hasMore?: boolean;
      nextCursor?: { since: number; afterType: string; afterId: string } | null;
      error?: string;
    };
    if (!pullRes.ok) {
      if ((pullRes.status === 401 || pullRes.status === 403) && isInvitedMember(session, businessId)) {
        await clearAllLocalBusinessData(businessId);
        clearAuthSession();
        throw new Error(
          'Tu acceso a esta organización fue revocado. Se limpiaron los datos locales por seguridad.',
        );
      }
      throw new Error(pullData.error || 'Error descargando cambios desde la nube.');
    }

    pulled += await applyRemoteChanges(pullData.changes || []);
    if (pullData.serverTime) {
      serverTime = pullData.serverTime;
    }

    if (pullData.hasMore && pullData.nextCursor) {
      cursorSince = pullData.nextCursor.since;
      afterType = pullData.nextCursor.afterType;
      afterId = pullData.nextCursor.afterId;
    } else {
      hasMore = false;
    }
  }

  setLastSyncedAt(businessId, serverTime);

  if (options.forceFullPush) {
    markBusinessMigrated(businessId);
  }

  return { pushed, pulled, serverTime };
}

function isInvitedMember(session: ReturnType<typeof getAuthSession>, businessId?: string): boolean {
  if (!session || !businessId) return false;
  const biz = session.businesses.find((b) => b.business_id === businessId);
  return !!biz && biz.role !== 'owner';
}

export async function clearAllLocalBusinessData(businessId?: string): Promise<void> {
  await db.transaction(
    'rw',
    [db.products, db.expenses, db.transactions, db.sales, db.customers, db.cashClosings],
    async () => {
      await Promise.all([
        db.products.clear(),
        db.expenses.clear(),
        db.transactions.clear(),
        db.sales.clear(),
        db.customers.clear(),
        db.cashClosings.clear(),
      ]);
    },
  );
  if (businessId) {
    setLastSyncedAt(businessId, 0);
  }
}

/**
 * Cierra sesión y, si el usuario es un invitado (seller/viewer), borra todos los datos
 * locales de la empresa en este dispositivo por seguridad.
 */
export async function logoutAndPurgeIfInvited(): Promise<{ purgedLocalData: boolean }> {
  const session = getAuthSession();
  const businessId = session?.activeBusinessId ?? undefined;
  const shouldPurge = isInvitedMember(session, businessId);

  if (shouldPurge) {
    await clearAllLocalBusinessData(businessId);
  }
  clearAuthSession();
  return { purgedLocalData: shouldPurge };
}

/**
 * Verifica con el servidor si un miembro invitado sigue perteneciendo a la organización.
 * Si fue expulsado o su sesión fue revocada, limpia los datos locales y cierra sesión.
 */
export async function verifyMembershipOrPurge(): Promise<'ok' | 'offline' | 'revoked'> {
  const session = getAuthSession();
  const businessId = session?.activeBusinessId ?? undefined;
  if (!session?.token || !businessId || !isInvitedMember(session, businessId)) {
    return 'ok';
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return 'offline';
  }

  const baseUrl = getApiBaseUrl();
  if (!baseUrl) return 'ok';

  try {
    const res = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${session.token}` },
    });
    if (res.status === 401 || res.status === 403) {
      await clearAllLocalBusinessData(businessId);
      clearAuthSession();
      return 'revoked';
    }
    if (res.ok) {
      const data = (await res.json()) as {
        businesses?: Array<{ business_id: string }>;
      };
      const stillMember = (data.businesses || []).some((b) => b.business_id === businessId);
      if (!stillMember) {
        await clearAllLocalBusinessData(businessId);
        clearAuthSession();
        return 'revoked';
      }
    }
  } catch {
    return 'offline';
  }
  return 'ok';
}

/**
 * Limpia los datos locales del dispositivo y descarga desde cero los datos de la empresa activa en la nube.
 * Ideal al iniciar sesión en un dispositivo con datos locales previos o al unirse a una organización.
 */
export async function resetAndPullFromCloud(): Promise<SyncResult> {
  const session = getAuthSession();
  const businessId = session?.activeBusinessId;
  if (!session?.token || !businessId) {
    throw new Error('Inicia sesión para descargar los datos de la nube.');
  }

  await clearAllLocalBusinessData(businessId);
  markBusinessMigrated(businessId);

  return syncWithCloud();
}
