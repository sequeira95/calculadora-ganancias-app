import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateProductProfit,
  calculateUnitCost,
  combineDateAndTime,
  createKeyedDebouncer,
  getSaleRemainingBalance,
  isWithinDateRange,
  parseFlexibleDate,
  parseSafeNumber,
  recalculateSaleItems,
  summarizeProducts,
  summarizeSales,
  summarizeTransactions,
} from '../src/utils/calculations.ts';
import { formatSecondaryCurrency } from '../src/utils/formatters.ts';
import { classifyUpdateSeverity, compareSemver } from '../src/utils/versionManager.ts';
import {
  createDefaultSettings,
  DEFAULT_CATEGORIES,
  resolveProductCategory,
  saveSettings,
} from '../src/composables/useSettings.ts';
import {
  buildDailySeries,
  buildPaddedDailySeries,
  computeTopProducts,
  getLowStockProducts,
} from '../src/utils/analytics.ts';
import {
  buildCashClosingRecord,
  computeCustomerMetrics,
  computeDailyCashSummary,
} from '../src/utils/cashRegisterService.ts';
import type { Customer, Product, Sale, Transaction } from '../src/types/models.ts';

void describe('Cálculos financieros', () => {
  void it('calcula costo unitario de forma segura', () => {
    assert.equal(calculateUnitCost(100, 4), 25);
    assert.equal(calculateUnitCost(100, 0), 0);
    assert.equal(calculateUnitCost(Number.NaN, 5), 0);
  });

  void it('separa correctamente productos estándar y personalizados', () => {
    const products: Product[] = [
      {
        id: 1,
        nombre: 'Camisa',
        cantidadInventario: 10,
        costoUnitario: 10,
        precioVentaUnitario: 18,
        cantidadVendida: 2,
        isCustom: false,
      },
      {
        id: 2,
        nombre: 'Bordado especial',
        cantidadInventario: 1,
        costoUnitario: 0,
        precioVentaUnitario: 15,
        cantidadVendida: 1,
        isCustom: true,
      },
    ];

    assert.equal(calculateProductProfit(products[0]!), 16);
    const summary = summarizeProducts(products);
    assert.equal(summary.standardSales, 36);
    assert.equal(summary.standardProfit, 16);
    assert.equal(summary.customSales, 15);
    assert.equal(summary.customProfit, 15);
    assert.equal(summary.totalSales, 51);
    assert.equal(summary.totalProfit, 31);
  });

  void it('mantiene consistencia exacta entre summarizeTransactions y summarizeSales', () => {
    const now = Date.now();
    const sale: Sale = {
      id: 1,
      date: now,
      customerName: 'Ana',
      total: 51,
      totalProfit: 31,
      items: [
        {
          itemId: 'i1',
          productId: 1,
          nombre: 'Camisa',
          quantity: 2,
          unitCost: 10,
          unitPrice: 18,
          total: 36,
          profit: 16,
          isCustom: false,
        },
        {
          itemId: 'i2',
          productId: 2,
          nombre: 'Bordado especial',
          quantity: 1,
          unitCost: 0,
          unitPrice: 15,
          total: 15,
          profit: 15,
          isCustom: true,
        },
      ],
    };

    const transactions: Transaction[] = [
      {
        id: 1,
        saleId: 1,
        type: 'sale',
        date: now,
        name: 'Camisa',
        quantity: 2,
        unitCost: 10,
        unitPrice: 18,
        total: 36,
        profit: 16,
        isCustom: false,
      },
      {
        id: 2,
        saleId: 1,
        type: 'sale',
        date: now,
        name: 'Bordado especial',
        quantity: 1,
        unitCost: 0,
        unitPrice: 15,
        total: 15,
        profit: 15,
        isCustom: true,
      },
      {
        id: 3,
        type: 'expense',
        date: now,
        name: 'Envío',
        quantity: 1,
        unitCost: 5,
        total: -5,
      },
    ];

    const txSummary = summarizeTransactions(transactions);
    const salesSummary = summarizeSales([sale]);

    assert.equal(txSummary.standardSales, salesSummary.standardSales);
    assert.equal(txSummary.standardGrossProfit, salesSummary.standardProfit);
    assert.equal(txSummary.customProfit, salesSummary.customProfit);
    assert.equal(txSummary.totalExpenses, 5);
    assert.equal(txSummary.netBalance, 11);
    assert.equal(txSummary.netBalanceIncludingCustom, 26);
  });
});

void describe('Fechas y parseo seguro', () => {
  void it('filtra rangos de fechas por día completo inclusivo', () => {
    const startDay = new Date(2026, 4, 10, 14, 30).getTime();
    const endDay = new Date(2026, 4, 12, 8, 0).getTime();

    const earlyOnStart = new Date(2026, 4, 10, 0, 5).getTime();
    const lateOnEnd = new Date(2026, 4, 12, 23, 55).getTime();
    const dayAfter = new Date(2026, 4, 13, 0, 1).getTime();

    assert.equal(isWithinDateRange(earlyOnStart, startDay, endDay), true);
    assert.equal(isWithinDateRange(lateOnEnd, startDay, endDay), true);
    assert.equal(isWithinDateRange(dayAfter, startDay, endDay), false);
  });

  void it('parsea formatos DD/MM/YYYY, DD/MM/YYYY HH:mm y YYYY-MM-DD', () => {
    const d1 = new Date(parseFlexibleDate('15/06/2026'));
    assert.equal(d1.getFullYear(), 2026);
    assert.equal(d1.getMonth(), 5);
    assert.equal(d1.getDate(), 15);

    const d2 = new Date(parseFlexibleDate('15/06/2026 18:45'));
    assert.equal(d2.getHours(), 18);
    assert.equal(d2.getMinutes(), 45);

    const d3 = new Date(parseFlexibleDate('2026-06-15'));
    assert.equal(d3.getFullYear(), 2026);
    assert.equal(d3.getMonth(), 5);
    assert.equal(d3.getDate(), 15);
  });

  void it('parsea números en formato latinoamericano y estadounidense', () => {
    assert.equal(parseSafeNumber('1.234,56'), 1234.56);
    assert.equal(parseSafeNumber('1,234.56'), 1234.56);
    assert.equal(parseSafeNumber('45,5'), 45.5);
    assert.equal(parseSafeNumber('invalido', 7), 7);
  });
});

void describe('Debouncer aislado por clave', () => {
  void it('guarda cambios concurrentes de distintos IDs sin cancelarse entre sí', async () => {
    const saved = new Map<number, number>();
    const debouncer = createKeyedDebouncer<number, [number]>((id, val) => {
      saved.set(id, val);
    }, 30);

    debouncer.schedule(1, 2);
    debouncer.schedule(2, 5);
    debouncer.schedule(1, 3);

    await new Promise((resolve) => setTimeout(resolve, 70));

    assert.equal(saved.get(1), 3);
    assert.equal(saved.get(2), 5);
  });
});

void describe('Configuración, Categorías y Versionado OTA', () => {
  void it('resuelve categorías manteniendo compatibilidad con productos isCustom', () => {
    const defaults = createDefaultSettings();
    assert.equal(defaults.trackInventoryStock, false);
    assert.equal(defaults.dataSaverMode, true);

    const standardCat = resolveProductCategory({ isCustom: false }, DEFAULT_CATEGORIES);
    assert.equal(standardCat.id, 'general');
    assert.equal(standardCat.separateAccounting, false);

    const customCat = resolveProductCategory({ isCustom: true }, DEFAULT_CATEGORIES);
    assert.equal(customCat.id, 'custom');
    assert.equal(customCat.separateAccounting, true);
  });

  void it('clasifica severidad de actualizaciones SemVer para OTA silencioso vs aviso', () => {
    assert.equal(compareSemver('1.1.0', '1.1.0'), 0);
    assert.equal(compareSemver('1.1.2', '1.1.1'), 1);
    assert.equal(classifyUpdateSeverity('1.1.0', '1.1.0'), 'none');
    assert.equal(classifyUpdateSeverity('1.1.0', '1.1.3'), 'patch'); // silenciosa
    assert.equal(classifyUpdateSeverity('1.1.0', '1.2.0'), 'minor'); // aviso in-app
    assert.equal(classifyUpdateSeverity('1.1.0', '2.0.0'), 'major'); // aviso in-app
  });

  void it('desactiva comprobantes por defecto (uso interno) y calcula analíticas del Dashboard', () => {
    const defaults = createDefaultSettings();
    assert.equal(defaults.enableReceipts, false);

    const now = new Date(2026, 5, 15, 12, 0).getTime();
    const txs: Transaction[] = [
      {
        id: 1,
        type: 'sale',
        date: now,
        name: 'Camisa',
        quantity: 3,
        unitCost: 10,
        unitPrice: 20,
        total: 60,
        profit: 30,
      },
      {
        id: 2,
        type: 'expense',
        date: now,
        name: 'Empaque',
        quantity: 1,
        unitCost: 5,
        total: -5,
      },
    ];

    const series = buildDailySeries(txs, 7);
    assert.equal(series.length, 1);
    assert.equal(series[0]?.sales, 60);
    assert.equal(series[0]?.profit, 30);
    assert.equal(series[0]?.expenses, 5);

    const padded = buildPaddedDailySeries(txs, 7, now);
    assert.equal(padded.length, 7);
    assert.equal(padded[6]?.sales, 60);
    assert.equal(padded[0]?.sales, 0);

    const top = computeTopProducts(txs, 5);
    assert.equal(top.length, 1);
    assert.equal(top[0]?.name, 'Camisa');
    assert.equal(top[0]?.profitSharePercent, 100);

    const lowStock = getLowStockProducts(
      [
        {
          id: 10,
          nombre: 'Gorra',
          cantidadInventario: 2,
          costoUnitario: 5,
          precioVentaUnitario: 10,
        },
        {
          id: 11,
          nombre: 'Pantalón',
          cantidadInventario: 15,
          costoUnitario: 12,
          precioVentaUnitario: 25,
        },
      ],
      5,
    );
    assert.equal(lowStock.length, 1);
    assert.equal(lowStock[0]?.nombre, 'Gorra');
  });

  void it('calcula saldos pendientes de cuentas por cobrar (fiados) y conversión multimoneda', () => {
    const sales: Sale[] = [
      {
        id: 1,
        date: Date.now(),
        customerName: 'Cliente Pagado',
        paymentStatus: 'paid',
        amountPaid: 50,
        total: 50,
        totalProfit: 20,
        items: [],
      },
      {
        id: 2,
        date: Date.now(),
        customerName: 'Cliente Abono Parcial',
        paymentStatus: 'partial',
        amountPaid: 15,
        total: 40,
        totalProfit: 16,
        items: [],
      },
      {
        id: 3,
        date: Date.now(),
        customerName: 'Cliente Fiado',
        paymentStatus: 'pending',
        amountPaid: 0,
        total: 30,
        totalProfit: 12,
        items: [],
      },
    ];

    assert.equal(getSaleRemainingBalance(sales[0]!), 0);
    assert.equal(getSaleRemainingBalance(sales[1]!), 25);
    assert.equal(getSaleRemainingBalance(sales[2]!), 30);

    const summary = summarizeSales(sales);
    assert.equal(summary.pendingInvoiceCount, 2);
    assert.equal(summary.totalPendingReceivable, 55);

    saveSettings({
      enableMultiCurrency: true,
      secondaryCurrencySymbol: 'Bs',
      exchangeRate: 50,
    });
    const converted = formatSecondaryCurrency(10);
    assert.equal(converted.includes('500'), true);
    assert.equal(converted.endsWith('Bs'), true);
  });

  void it('combina fecha y hora al editar factura y recalcula totales/ganancias de ítems', () => {
    const orig = new Date(2026, 10, 30, 14, 25, 42, 123).getTime();
    const newDay = new Date(2026, 11, 2, 0, 0, 0, 0).getTime();
    const combined = new Date(combineDateAndTime(newDay, '16:40', orig));

    assert.equal(combined.getFullYear(), 2026);
    assert.equal(combined.getMonth(), 11);
    assert.equal(combined.getDate(), 2);
    assert.equal(combined.getHours(), 16);
    assert.equal(combined.getMinutes(), 40);
    assert.equal(combined.getSeconds(), 42);

    const recalculated = recalculateSaleItems([
      {
        itemId: 'x1',
        productId: 1,
        nombre: 'Camisa',
        quantity: 3,
        unitCost: 10,
        unitPrice: 22,
        total: 0,
        profit: 0,
        isCustom: false,
      },
      {
        itemId: 'x2',
        productId: 2,
        nombre: 'Bordado',
        quantity: 2,
        unitCost: 2.5,
        unitPrice: 12.5,
        total: 0,
        profit: 0,
        isCustom: true,
      },
    ]);

    assert.equal(recalculated.total, 91);
    assert.equal(recalculated.totalProfit, 56);
    assert.equal(recalculated.items[0]?.total, 66);
    assert.equal(recalculated.items[0]?.profit, 36);
  });

  void it('calcula arqueo de caja diario, diferencia física y métricas por cliente', () => {
    const today = new Date(2026, 11, 1, 10, 0).getTime();
    const yesterday = new Date(2026, 10, 30, 10, 0).getTime();

    const sales: Sale[] = [
      {
        id: 1,
        date: today,
        customerName: 'María Pérez',
        customerPhone: '04141234567',
        paymentMethod: 'Efectivo',
        paymentStatus: 'paid',
        amountPaid: 40,
        total: 40,
        totalProfit: 15,
        items: [],
      },
      {
        id: 2,
        date: today,
        customerName: 'María Pérez',
        paymentMethod: 'Pago Móvil',
        paymentStatus: 'partial',
        amountPaid: 10,
        total: 30,
        totalProfit: 12,
        items: [],
      },
      {
        id: 3,
        date: yesterday,
        customerName: 'Otro',
        paymentMethod: 'Efectivo',
        paymentStatus: 'paid',
        amountPaid: 100,
        total: 100,
        totalProfit: 50,
        items: [],
      },
    ];

    const transactions: Transaction[] = [
      {
        id: 10,
        type: 'expense',
        date: today,
        name: 'Hielo',
        quantity: 1,
        unitCost: 5,
        total: -5,
      },
    ];

    const summary = computeDailyCashSummary(sales, transactions, today, 20);
    assert.equal(summary.invoiceCount, 2);
    assert.equal(summary.totalSales, 70);
    assert.equal(summary.totalCollected, 50);
    assert.equal(summary.totalPendingCredit, 20);
    assert.equal(summary.totalExpenses, 5);
    assert.equal(summary.cashCollected, 40);
    // 20 base + 40 efectivo - 5 gastos = 55
    assert.equal(summary.cashInDrawerExpected, 55);
    assert.equal(summary.byMethod['Efectivo'], 40);
    assert.equal(summary.byMethod['Pago Móvil'], 10);

    const closing = buildCashClosingRecord({
      date: today,
      openingCash: 20,
      cashCounted: 53,
      summary,
      notes: 'Faltaron 2 de vuelto',
    });
    assert.equal(closing.difference, -2);

    const customers: Customer[] = [
      { id: 1, name: 'María Pérez', phone: '0414-1234567' },
      { id: 2, name: 'Cliente Nuevo', phone: '04120000000' },
    ];
    const metrics = computeCustomerMetrics(customers, sales);
    assert.equal(metrics[0]?.invoiceCount, 2);
    assert.equal(metrics[0]?.totalPurchased, 70);
    assert.equal(metrics[0]?.totalPendingDebt, 20);
    assert.equal(metrics[1]?.invoiceCount, 0);
  });
});
