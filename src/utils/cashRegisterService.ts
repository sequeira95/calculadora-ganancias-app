// src/utils/cashRegisterService.ts

import type { CashClosing, Customer, Sale, Transaction } from 'src/types/models';
import { getSaleRemainingBalance, isWithinDateRange, roundMoney } from './calculations.ts';

export interface DailyCashSummary {
  invoiceCount: number;
  totalSales: number;
  totalCollected: number;
  totalPendingCredit: number;
  totalExpenses: number;
  cashCollected: number;
  cashInDrawerExpected: number;
  byMethod: Record<string, number>;
}

export interface CustomerMetrics {
  customer: Customer;
  invoiceCount: number;
  totalPurchased: number;
  totalPendingDebt: number;
  lastPurchaseDate: number | null;
}

function isCashMethod(methodName: string): boolean {
  const normalized = methodName.trim().toLowerCase();
  return normalized === 'efectivo' || normalized === 'cash';
}

/**
 * Calcula el arqueo de caja para un día específico cruzando facturas y gastos.
 */
export function computeDailyCashSummary(
  sales: Sale[],
  transactions: Transaction[],
  targetDate: number,
  openingCash = 0,
): DailyCashSummary {
  const daySales = sales.filter((s) => isWithinDateRange(s.date, targetDate, targetDate));
  const dayExpenses = transactions.filter(
    (tx) => tx.type === 'expense' && isWithinDateRange(tx.date, targetDate, targetDate),
  );

  let totalSales = 0;
  let totalCollected = 0;
  let totalPendingCredit = 0;
  let cashCollected = 0;
  const byMethod: Record<string, number> = {};

  for (const sale of daySales) {
    totalSales += sale.total;
    const remaining = getSaleRemainingBalance(sale);
    const collected = Math.max(0, roundMoney(sale.total - remaining));
    totalCollected += collected;
    totalPendingCredit += remaining;

    const method = (sale.paymentMethod || 'Efectivo').trim() || 'Efectivo';
    byMethod[method] = roundMoney((byMethod[method] || 0) + collected);

    if (isCashMethod(method)) {
      cashCollected += collected;
    }
  }

  let totalExpenses = 0;
  for (const tx of dayExpenses) {
    totalExpenses += Math.abs(tx.total);
  }

  const safeOpening = Math.max(0, Number.isFinite(openingCash) ? openingCash : 0);
  const cashInDrawerExpected = roundMoney(safeOpening + cashCollected - totalExpenses);

  return {
    invoiceCount: daySales.length,
    totalSales: roundMoney(totalSales),
    totalCollected: roundMoney(totalCollected),
    totalPendingCredit: roundMoney(totalPendingCredit),
    totalExpenses: roundMoney(totalExpenses),
    cashCollected: roundMoney(cashCollected),
    cashInDrawerExpected,
    byMethod,
  };
}

export function buildCashClosingRecord(params: {
  date: number;
  openingCash: number;
  cashCounted: number;
  summary: DailyCashSummary;
  notes?: string;
}): Omit<CashClosing, 'id'> {
  const now = Date.now();
  const safeCounted = Math.max(0, Number.isFinite(params.cashCounted) ? params.cashCounted : 0);
  const difference = roundMoney(safeCounted - params.summary.cashInDrawerExpected);

  return {
    date: params.date,
    closedAt: now,
    openingCash: roundMoney(Math.max(0, params.openingCash || 0)),
    totalSales: params.summary.totalSales,
    totalCollected: params.summary.totalCollected,
    totalPendingCredit: params.summary.totalPendingCredit,
    totalExpenses: params.summary.totalExpenses,
    cashInDrawerExpected: params.summary.cashInDrawerExpected,
    cashCounted: roundMoney(safeCounted),
    difference,
    byMethod: { ...params.summary.byMethod },
    ...(params.notes?.trim() ? { notes: params.notes.trim() } : {}),
    updatedAt: now,
  };
}

/**
 * Cruza el directorio de clientes con el historial de ventas para calcular compras totales y fiados.
 */
export function computeCustomerMetrics(customers: Customer[], sales: Sale[]): CustomerMetrics[] {
  return customers.map((customer) => {
    const cleanName = customer.name.trim().toLowerCase();
    const cleanPhone = (customer.phone || '').replace(/\D/g, '');

    let invoiceCount = 0;
    let totalPurchased = 0;
    let totalPendingDebt = 0;
    let lastPurchaseDate: number | null = null;

    for (const sale of sales) {
      const saleName = sale.customerName.trim().toLowerCase();
      const salePhone = (sale.customerPhone || '').replace(/\D/g, '');

      const matchesByName = cleanName.length > 0 && saleName === cleanName;
      const matchesByPhone = cleanPhone.length >= 6 && salePhone === cleanPhone;

      if (matchesByName || matchesByPhone) {
        invoiceCount += 1;
        totalPurchased += sale.total;
        totalPendingDebt += getSaleRemainingBalance(sale);
        if (lastPurchaseDate === null || sale.date > lastPurchaseDate) {
          lastPurchaseDate = sale.date;
        }
      }
    }

    return {
      customer,
      invoiceCount,
      totalPurchased: roundMoney(totalPurchased),
      totalPendingDebt: roundMoney(totalPendingDebt),
      lastPurchaseDate,
    };
  });
}
