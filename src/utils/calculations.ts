// src/utils/calculations.ts

import type { Product, Sale, Transaction } from 'src/types/models';

export interface ProductSummary {
  standardProfit: number;
  standardSales: number;
  customProfit: number;
  customSales: number;
  totalProfit: number;
  totalSales: number;
}

export interface TransactionSummary {
  standardSales: number;
  customSales: number;
  totalSalesAll: number;
  standardGrossProfit: number;
  customProfit: number;
  totalGrossProfitAll: number;
  totalExpenses: number;
  netBalance: number;
  netBalanceIncludingCustom: number;
  saleItemCount: number;
  customItemCount: number;
  expenseItemCount: number;
}

export interface SalesSummary {
  invoiceCount: number;
  standardSales: number;
  customSales: number;
  totalSales: number;
  standardProfit: number;
  customProfit: number;
  totalProfit: number;
  totalPendingReceivable: number;
  pendingInvoiceCount: number;
}

export function getSaleRemainingBalance(
  sale: Pick<Sale, 'total' | 'paymentStatus' | 'amountPaid'>,
): number {
  if (!sale.paymentStatus || sale.paymentStatus === 'paid') return 0;
  const paid = Math.max(0, sale.amountPaid ?? 0);
  return Math.max(0, roundMoney(sale.total - paid));
}

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateUnitCost(totalCost: number, quantity: number): number {
  if (!Number.isFinite(totalCost) || !Number.isFinite(quantity) || quantity <= 0) {
    return 0;
  }
  return totalCost / quantity;
}

export function calculateProductProfit(
  product: Pick<Product, 'precioVentaUnitario' | 'costoUnitario' | 'cantidadVendida'>,
): number {
  const qty = product.cantidadVendida || 0;
  if (qty <= 0) return 0;
  return (product.precioVentaUnitario - product.costoUnitario) * qty;
}

export function calculateProductSaleTotal(
  product: Pick<Product, 'precioVentaUnitario' | 'cantidadVendida'>,
): number {
  const qty = product.cantidadVendida || 0;
  if (qty <= 0) return 0;
  return product.precioVentaUnitario * qty;
}

export function summarizeProducts(products: Product[]): ProductSummary {
  let standardProfit = 0;
  let standardSales = 0;
  let customProfit = 0;
  let customSales = 0;

  for (const p of products) {
    const qty = p.cantidadVendida || 0;
    if (qty <= 0) continue;

    const profit = (p.precioVentaUnitario - p.costoUnitario) * qty;
    const sale = p.precioVentaUnitario * qty;

    if (p.isCustom) {
      customProfit += profit;
      customSales += sale;
    } else {
      standardProfit += profit;
      standardSales += sale;
    }
  }

  return {
    standardProfit,
    standardSales,
    customProfit,
    customSales,
    totalProfit: standardProfit + customProfit,
    totalSales: standardSales + customSales,
  };
}

export function summarizeTransactions(transactions: Transaction[]): TransactionSummary {
  let standardSales = 0;
  let customSales = 0;
  let standardGrossProfit = 0;
  let customProfit = 0;
  let totalExpenses = 0;
  let saleItemCount = 0;
  let customItemCount = 0;
  let expenseItemCount = 0;

  for (const tx of transactions) {
    if (tx.type === 'expense') {
      totalExpenses += Math.abs(tx.total);
      expenseItemCount += 1;
    } else if (tx.isCustom) {
      customSales += tx.total;
      customProfit += tx.profit || 0;
      customItemCount += 1;
    } else {
      standardSales += tx.total;
      standardGrossProfit += tx.profit || 0;
      saleItemCount += 1;
    }
  }

  return {
    standardSales,
    customSales,
    totalSalesAll: standardSales + customSales,
    standardGrossProfit,
    customProfit,
    totalGrossProfitAll: standardGrossProfit + customProfit,
    totalExpenses,
    netBalance: standardGrossProfit - totalExpenses,
    netBalanceIncludingCustom: standardGrossProfit + customProfit - totalExpenses,
    saleItemCount,
    customItemCount,
    expenseItemCount,
  };
}

export function summarizeSales(sales: Sale[]): SalesSummary {
  let standardSales = 0;
  let customSales = 0;
  let standardProfit = 0;
  let customProfit = 0;
  let totalPendingReceivable = 0;
  let pendingInvoiceCount = 0;

  for (const sale of sales) {
    const remaining = getSaleRemainingBalance(sale);
    if (remaining > 0) {
      totalPendingReceivable += remaining;
      pendingInvoiceCount += 1;
    }

    if (sale.items && sale.items.length > 0) {
      for (const item of sale.items) {
        if (item.isCustom) {
          customSales += item.total;
          customProfit += item.profit;
        } else {
          standardSales += item.total;
          standardProfit += item.profit;
        }
      }
    } else {
      standardSales += sale.total;
      standardProfit += sale.totalProfit;
    }
  }

  return {
    invoiceCount: sales.length,
    standardSales,
    customSales,
    totalSales: standardSales + customSales,
    standardProfit,
    customProfit,
    totalProfit: standardProfit + customProfit,
    totalPendingReceivable,
    pendingInvoiceCount,
  };
}

/**
 * Combina la fecha (año/mes/día) de un timestamp con una hora en formato "HH:mm"
 * (conservando los segundos del timestamp original de referencia si se proporciona).
 */
export function combineDateAndTime(
  dateTimestamp: number,
  timeHHmm: string,
  referenceTimestamp?: number,
): number {
  const base = new Date(dateTimestamp);
  const [hourStr = '0', minStr = '0'] = timeHHmm.split(':');
  const hour = Math.min(23, Math.max(0, parseInt(hourStr, 10) || 0));
  const min = Math.min(59, Math.max(0, parseInt(minStr, 10) || 0));
  const ref = referenceTimestamp !== undefined ? new Date(referenceTimestamp) : null;
  const sec = ref ? ref.getSeconds() : 0;
  const ms = ref ? ref.getMilliseconds() : 0;
  return new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate(),
    hour,
    min,
    sec,
    ms,
  ).getTime();
}

/**
 * Recalcula los totales y ganancias de los ítems de una factura al editar cantidades o precios.
 */
export function recalculateSaleItems(items: Sale['items']): {
  items: Sale['items'];
  total: number;
  totalProfit: number;
} {
  const recalculated = items.map((item) => {
    const qty = Math.max(1, Math.round(item.quantity || 1));
    const unitPrice = Math.max(0, Number.isFinite(item.unitPrice) ? item.unitPrice : 0);
    const unitCost = Math.max(0, Number.isFinite(item.unitCost) ? item.unitCost : 0);
    const total = roundMoney(unitPrice * qty);
    const profit = roundMoney((unitPrice - unitCost) * qty);
    return {
      ...item,
      quantity: qty,
      unitPrice,
      unitCost,
      total,
      profit,
    };
  });

  const total = roundMoney(recalculated.reduce((acc, item) => acc + item.total, 0));
  const totalProfit = roundMoney(recalculated.reduce((acc, item) => acc + item.profit, 0));

  return { items: recalculated, total, totalProfit };
}

/**
 * Devuelve el timestamp a las 00:00:00.000 hora local del día indicado.
 */
export function getStartOfDay(timestamp: number): number {
  const d = new Date(timestamp);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/**
 * Devuelve el timestamp a las 23:59:59.999 hora local del día indicado.
 */
export function getEndOfDay(timestamp: number): number {
  const d = new Date(timestamp);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

/**
 * Evalúa si un timestamp cae dentro del rango de fechas inclusivo (por día completo).
 */
export function isWithinDateRange(
  timestamp: number,
  from: number | null,
  to: number | null,
): boolean {
  if (from !== null && timestamp < getStartOfDay(from)) {
    return false;
  }
  if (to !== null && timestamp > getEndOfDay(to)) {
    return false;
  }
  return true;
}

/**
 * Parsea fechas en formato DD/MM/YYYY, DD/MM/YYYY HH:mm, YYYY-MM-DD o serial numérico de Excel.
 */
export function parseFlexibleDate(raw: unknown, fallback: number = Date.now()): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    // Número serial de fecha de Excel (días desde 1899-12-30)
    if (raw > 20000 && raw < 100000) {
      const excelEpoch = Date.UTC(1899, 11, 30);
      return excelEpoch + Math.round(raw * 86400 * 1000);
    }
    return raw;
  }

  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;

  const [datePart = '', timePart = '00:00'] = trimmed.split(/\s+/);
  const [hourStr = '0', minStr = '0'] = timePart.split(':');
  const hour = parseInt(hourStr, 10) || 0;
  const min = parseInt(minStr, 10) || 0;

  if (datePart.includes('/')) {
    const parts = datePart.split('/').map((n) => parseInt(n, 10));
    if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
      const [day, month, year] = parts as [number, number, number];
      if (day >= 1 && day <= 31 && month >= 1 && month <= 12 && year >= 1900) {
        return new Date(year, month - 1, day, hour, min).getTime();
      }
    }
  }

  if (datePart.includes('-')) {
    const parts = datePart.split('-').map((n) => parseInt(n, 10));
    if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
      const [year, month, day] = parts as [number, number, number];
      if (day >= 1 && day <= 31 && month >= 1 && month <= 12 && year >= 1900) {
        return new Date(year, month - 1, day, hour, min).getTime();
      }
    }
  }

  const parsed = Date.parse(trimmed);
  return Number.isNaN(parsed) ? fallback : parsed;
}

/**
 * Convierte valores crudos provenientes de Excel (número o texto con separadores) a número seguro.
 */
export function parseSafeNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : fallback;
  }
  if (typeof value === 'string') {
    const cleaned = value.trim().replace(/\s+/g, '');
    if (!cleaned) return fallback;
    // Soporta tanto "1.234,56" (es-VE) como "1234.56" (en-US)
    const normalized =
      cleaned.includes(',') && cleaned.includes('.')
        ? cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')
          ? cleaned.replace(/\./g, '').replace(',', '.')
          : cleaned.replace(/,/g, '')
        : cleaned.includes(',')
          ? cleaned.replace(',', '.')
          : cleaned;
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

export function generateItemId(prefix = 'item'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export interface KeyedDebouncer<K, TArgs extends unknown[]> {
  schedule: (key: K, ...args: TArgs) => void;
  cancel: (key: K) => void;
  cancelAll: () => void;
}

/**
 * Crea un debouncer aislado por clave (ej. productId) para evitar que ediciones rápidas
 * en diferentes filas cancelen el guardado en BD de otras filas.
 */
export function createKeyedDebouncer<K, TArgs extends unknown[]>(
  fn: (key: K, ...args: TArgs) => void | Promise<void>,
  delayMs: number,
): KeyedDebouncer<K, TArgs> {
  const timers = new Map<K, ReturnType<typeof setTimeout>>();

  return {
    schedule(key: K, ...args: TArgs) {
      const existing = timers.get(key);
      if (existing) {
        clearTimeout(existing);
      }
      const timer = setTimeout(() => {
        timers.delete(key);
        void fn(key, ...args);
      }, delayMs);
      timers.set(key, timer);
    },
    cancel(key: K) {
      const existing = timers.get(key);
      if (existing) {
        clearTimeout(existing);
        timers.delete(key);
      }
    },
    cancelAll() {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    },
  };
}
