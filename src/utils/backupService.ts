// src/utils/backupService.ts

import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { db } from 'src/utils/db';
import type {
  AppSettings,
  CashClosing,
  Customer,
  Expense,
  Product,
  Sale,
  Transaction,
} from 'src/types/models';
import { getActiveSettings, saveSettings } from 'src/composables/useSettings';
import { exportToExcel } from 'src/utils/excelExporter';
import { formatDate } from 'src/utils/formatters';
import { showErrorNotification, showSuccessNotification } from 'src/utils/notifications';

export interface FullBackupPayload {
  schemaVersion: number;
  exportedAt: number;
  appName: string;
  settings: AppSettings;
  data: {
    products: Product[];
    expenses: Expense[];
    transactions: Transaction[];
    sales: Sale[];
    customers?: Customer[];
    cashClosings?: CashClosing[];
  };
}

export interface RestoreBackupResult {
  productsCount: number;
  expensesCount: number;
  transactionsCount: number;
  salesCount: number;
}

export async function buildFullBackupPayload(): Promise<FullBackupPayload> {
  const [products, expenses, transactions, sales, customers, cashClosings] = await Promise.all([
    db.products.toArray(),
    db.expenses.toArray(),
    db.transactions.toArray(),
    db.sales.toArray(),
    db.customers.toArray(),
    db.cashClosings.toArray(),
  ]);

  const settings = getActiveSettings();

  return {
    schemaVersion: 8,
    exportedAt: Date.now(),
    appName: 'Calculadora de Ganancias',
    settings,
    data: {
      products,
      expenses,
      transactions,
      sales,
      customers,
      cashClosings,
    },
  };
}

export async function exportFullBackup(): Promise<void> {
  try {
    const payload = await buildFullBackupPayload();
    const jsonString = JSON.stringify(payload, null, 2);
    const dateTag = formatDate(payload.exportedAt, 'YYYY-MM-DD');
    const fileName = `Respaldo_Ganancias_${dateTag}.json`;

    if (Capacitor.getPlatform() === 'web') {
      const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showSuccessNotification('Respaldo completo descargado con éxito.');
      return;
    }

    // En móvil (Capacitor): guardar y abrir menú nativo de compartir (Drive, WhatsApp, etc.)
    const saved = await Filesystem.writeFile({
      path: fileName,
      data: jsonString,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });

    await Share.share({
      title: 'Respaldo de Calculadora de Ganancias',
      text: `Respaldo completo generado el ${formatDate(payload.exportedAt, 'DD/MM/YYYY')}`,
      url: saved.uri,
      dialogTitle: 'Guardar o enviar respaldo',
    });

    showSuccessNotification('Respaldo generado con éxito.');
  } catch (error) {
    console.error('Error al exportar respaldo:', error);
    showErrorNotification('No se pudo generar el respaldo completo.');
  }
}

function isValidBackupPayload(raw: unknown): raw is FullBackupPayload {
  if (!raw || typeof raw !== 'object') return false;
  const candidate = raw as Record<string, unknown>;
  if (!candidate.data || typeof candidate.data !== 'object') return false;
  const data = candidate.data as Record<string, unknown>;
  return (
    Array.isArray(data.products) &&
    Array.isArray(data.expenses) &&
    Array.isArray(data.transactions) &&
    Array.isArray(data.sales)
  );
}

export async function restoreFullBackupFromFile(
  file: File,
  mode: 'replace' | 'merge' = 'replace',
): Promise<RestoreBackupResult> {
  const text = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('El archivo seleccionado no es un JSON válido.');
  }

  if (!isValidBackupPayload(parsed)) {
    throw new Error('El archivo no tiene el formato de respaldo de la aplicación.');
  }

  const { products, expenses, transactions, sales, customers = [], cashClosings = [] } = parsed.data;

  await db.transaction(
    'rw',
    [db.products, db.expenses, db.transactions, db.sales, db.customers, db.cashClosings],
    async () => {
      if (mode === 'replace') {
        await Promise.all([
          db.products.clear(),
          db.expenses.clear(),
          db.transactions.clear(),
          db.sales.clear(),
          db.customers.clear(),
          db.cashClosings.clear(),
        ]);
        await db.products.bulkPut(products);
        await db.expenses.bulkPut(expenses);
        await db.transactions.bulkPut(transactions);
        await db.sales.bulkPut(sales);
        if (customers.length > 0) await db.customers.bulkPut(customers);
        if (cashClosings.length > 0) await db.cashClosings.bulkPut(cashClosings);
      } else {
        const cleanProducts = products.map(({ id: _id, ...rest }) => {
          void _id;
          return rest as Product;
        });
        const cleanExpenses = expenses.map(({ id: _id, ...rest }) => {
          void _id;
          return rest as Expense;
        });
        const cleanTransactions = transactions.map(({ id: _id, ...rest }) => {
          void _id;
          return rest as Transaction;
        });
        const cleanSales = sales.map(({ id: _id, ...rest }) => {
          void _id;
          return rest as Sale;
        });
        const cleanCustomers = customers.map(({ id: _id, ...rest }) => {
          void _id;
          return rest as Customer;
        });
        const cleanClosings = cashClosings.map(({ id: _id, ...rest }) => {
          void _id;
          return rest as CashClosing;
        });

        await db.products.bulkAdd(cleanProducts);
        await db.expenses.bulkAdd(cleanExpenses);
        await db.transactions.bulkAdd(cleanTransactions);
        await db.sales.bulkAdd(cleanSales);
        if (cleanCustomers.length > 0) await db.customers.bulkAdd(cleanCustomers);
        if (cleanClosings.length > 0) await db.cashClosings.bulkAdd(cleanClosings);
      }
    },
  );

  if (parsed.settings && typeof parsed.settings === 'object') {
    saveSettings(parsed.settings);
  }

  return {
    productsCount: products.length,
    expensesCount: expenses.length,
    transactionsCount: transactions.length,
    salesCount: sales.length,
  };
}

export async function downloadProductTemplateExcel(): Promise<void> {
  const sampleData = [
    {
      nombre: 'Camisa Clásica (Ejemplo)',
      cantidad: 10,
      costo_total: 100,
      precio_venta: 18,
    },
    {
      nombre: 'Gorra Bordada (Ejemplo)',
      cantidad: 5,
      costo_total: 25,
      precio_venta: 10,
    },
  ];
  await exportToExcel({
    data: sampleData,
    fileName: 'Plantilla_Productos',
    worksheetName: 'Productos',
  });
}

export async function downloadExpenseTemplateExcel(): Promise<void> {
  const sampleData = [
    {
      nombre: 'Bolsas de Empaque (Ejemplo)',
      valor: 2.5,
    },
    {
      nombre: 'Servicio de Envío (Ejemplo)',
      valor: 5.0,
    },
  ];
  await exportToExcel({
    data: sampleData,
    fileName: 'Plantilla_Gastos',
    worksheetName: 'Gastos',
  });
}
