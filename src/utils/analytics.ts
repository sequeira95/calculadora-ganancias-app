// src/utils/analytics.ts

import type { Product, Transaction } from 'src/types/models';
import { formatDate } from './formatters.ts';
import { getStartOfDay } from './calculations.ts';

export interface DailyChartPoint {
  dateKey: string;
  label: string;
  timestamp: number;
  sales: number;
  profit: number;
  expenses: number;
}

export interface TopProductMetric {
  name: string;
  quantitySold: number;
  totalRevenue: number;
  totalProfit: number;
  profitSharePercent: number;
  isCustom: boolean;
}

export interface LowStockProduct {
  id: number;
  nombre: string;
  cantidadInventario: number;
}

/**
 * Agrupa transacciones por día para graficar tendencia de Ventas, Ganancias y Gastos.
 */
export function buildDailySeries(
  transactions: Transaction[],
  maxDays = 7,
): DailyChartPoint[] {
  const buckets = new Map<number, DailyChartPoint>();

  for (const tx of transactions) {
    const dayStart = getStartOfDay(tx.date);
    let bucket = buckets.get(dayStart);
    if (!bucket) {
      bucket = {
        dateKey: formatDate(dayStart, 'YYYY-MM-DD'),
        label: formatDate(dayStart, 'DD/MM'),
        timestamp: dayStart,
        sales: 0,
        profit: 0,
        expenses: 0,
      };
      buckets.set(dayStart, bucket);
    }

    if (tx.type === 'expense') {
      bucket.expenses += Math.abs(tx.total);
    } else {
      bucket.sales += tx.total;
      bucket.profit += tx.profit || 0;
    }
  }

  const sorted = Array.from(buckets.values()).sort((a, b) => a.timestamp - b.timestamp);
  return maxDays > 0 ? sorted.slice(-maxDays) : sorted;
}

/**
 * Genera una serie continua de exactamente `days` días hasta `endTimestamp`,
 * rellenando con 0 los días sin movimientos para que el gráfico mantenga proporción visual.
 */
export function buildPaddedDailySeries(
  transactions: Transaction[],
  days = 7,
  endTimestamp: number = Date.now(),
): DailyChartPoint[] {
  const rawSeries = buildDailySeries(transactions, 0);
  const byDay = new Map<number, DailyChartPoint>();
  for (const pt of rawSeries) {
    byDay.set(pt.timestamp, pt);
  }

  const endDay = getStartOfDay(endTimestamp);
  const result: DailyChartPoint[] = [];

  for (let i = days - 1; i >= 0; i--) {
    const dayStart = getStartOfDay(endDay - i * 86400000);
    const existing = byDay.get(dayStart);
    if (existing) {
      result.push(existing);
    } else {
      result.push({
        dateKey: formatDate(dayStart, 'YYYY-MM-DD'),
        label: formatDate(dayStart, 'DD/MM'),
        timestamp: dayStart,
        sales: 0,
        profit: 0,
        expenses: 0,
      });
    }
  }

  return result;
}

/**
 * Calcula el ranking de productos más rentables / más vendidos en el conjunto de transacciones dado.
 */
export function computeTopProducts(
  transactions: Transaction[],
  limit = 5,
): TopProductMetric[] {
  const map = new Map<string, TopProductMetric>();
  let totalPositiveProfit = 0;

  for (const tx of transactions) {
    if (tx.type !== 'sale') continue;
    const key = tx.name.trim().toLowerCase();
    if (!key) continue;

    let entry = map.get(key);
    if (!entry) {
      entry = {
        name: tx.name,
        quantitySold: 0,
        totalRevenue: 0,
        totalProfit: 0,
        profitSharePercent: 0,
        isCustom: !!tx.isCustom,
      };
      map.set(key, entry);
    }

    entry.quantitySold += tx.quantity;
    entry.totalRevenue += tx.total;
    entry.totalProfit += tx.profit || 0;
    if ((tx.profit || 0) > 0) {
      totalPositiveProfit += tx.profit || 0;
    }
  }

  const list = Array.from(map.values()).sort((a, b) => b.totalProfit - a.totalProfit);

  for (const item of list) {
    item.profitSharePercent =
      totalPositiveProfit > 0 && item.totalProfit > 0
        ? Math.min(100, Math.round((item.totalProfit / totalPositiveProfit) * 100))
        : 0;
  }

  return list.slice(0, limit);
}

/**
 * Filtra productos con inventario igual o menor al umbral de stock bajo.
 */
export function getLowStockProducts(
  products: Product[],
  threshold: number,
): LowStockProduct[] {
  return products
    .filter((p): p is Product & { id: number } => typeof p.id === 'number')
    .filter((p) => p.cantidadInventario <= threshold)
    .sort((a, b) => a.cantidadInventario - b.cantidadInventario)
    .map((p) => ({
      id: p.id,
      nombre: p.nombre,
      cantidadInventario: p.cantidadInventario,
    }));
}
