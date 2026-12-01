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
import { getApiBaseUrl, getAuthSession } from 'src/composables/useAuth';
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
    if (conn?.type && conn.type !== 'wifi' && conn.type !== 'ethernet' && !options.forceFullPush) {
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
        throw new Error(pushData.error || 'Error subiendo cambios a la nube.');
      }
      pushed += pushData.applied || slice.length;
    }
  }

  const pullRes = await fetch(
    `${baseUrl}/api/sync?businessId=${encodeURIComponent(businessId)}&since=${lastSync}`,
    {
      method: 'GET',
      headers: { Authorization: `Bearer ${session.token}` },
    },
  );
  const pullData = (await pullRes.json()) as {
    changes?: RemoteSyncRow[];
    serverTime?: number;
    error?: string;
  };
  if (!pullRes.ok) {
    throw new Error(pullData.error || 'Error descargando cambios desde la nube.');
  }

  const pulled = await applyRemoteChanges(pullData.changes || []);
  const serverTime = pullData.serverTime || Date.now();
  setLastSyncedAt(businessId, serverTime);

  if (options.forceFullPush) {
    markBusinessMigrated(businessId);
  }

  return { pushed, pulled, serverTime };
}
