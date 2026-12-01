// src/utils/excelImporter.ts

import type { Expense, Product, Sale, SaleItem, Transaction } from 'src/types/models';
import {
  calculateUnitCost,
  generateItemId,
  parseFlexibleDate,
  parseSafeNumber,
} from 'src/utils/calculations';

function toSafeString(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

async function readFirstSheetMatrix(file: File): Promise<unknown[][]> {
  const { read, utils } = await import('xlsx');
  const buffer = await file.arrayBuffer();
  const data = new Uint8Array(buffer);
  const workbook = read(data, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('El archivo Excel no contiene hojas.');
  }
  const worksheet = workbook.Sheets[sheetName];
  if (!worksheet) {
    throw new Error(`La hoja '${sheetName}' no se encontró.`);
  }
  return utils.sheet_to_json<unknown[]>(worksheet, { header: 1, defval: '' });
}

function isRowEmpty(row: unknown[]): boolean {
  return !row || row.every((cell) => toSafeString(cell) === '');
}

function looksLikeHeaderRow(row: unknown[], numericColumnIndices: number[]): boolean {
  if (!row || row.length === 0) return false;
  return numericColumnIndices.some((idx) => {
    const val = row[idx];
    if (typeof val === 'number') return false;
    const text = toSafeString(val);
    if (!text) return false;
    // Si una columna que debería ser numérica contiene letras, es un encabezado
    return /[a-zA-Z]/.test(text);
  });
}

export async function parseProductsFromExcel(file: File): Promise<Product[]> {
  const rows = await readFirstSheetMatrix(file);
  const nonEmptyRows = rows.filter((r) => !isRowEmpty(r));
  if (nonEmptyRows.length === 0) {
    throw new Error('El archivo Excel está vacío.');
  }

  const startIndex = looksLikeHeaderRow(nonEmptyRows[0] ?? [], [1, 2, 3]) ? 1 : 0;
  const now = Date.now();
  const products: Product[] = [];

  for (let i = startIndex; i < nonEmptyRows.length; i++) {
    const row = nonEmptyRows[i] ?? [];
    const nombre = toSafeString(row[0]);
    if (!nombre) continue;

    const cantidadInventario = Math.max(0, Math.round(parseSafeNumber(row[1], 0)));
    const costoTotal = Math.max(0, parseSafeNumber(row[2], 0));
    const precioVentaUnitario = Math.max(0, parseSafeNumber(row[3], 0));

    products.push({
      nombre,
      cantidadInventario,
      costoUnitario: calculateUnitCost(costoTotal, cantidadInventario),
      precioVentaUnitario,
      cantidadVendida: 0,
      comment: '',
      isCustom: false,
      updatedAt: now,
    });
  }

  if (products.length === 0) {
    throw new Error('No se encontraron productos válidos en el archivo.');
  }

  return products;
}

export async function parseExpensesFromExcel(file: File): Promise<Omit<Expense, 'id'>[]> {
  const rows = await readFirstSheetMatrix(file);
  const nonEmptyRows = rows.filter((r) => !isRowEmpty(r));
  if (nonEmptyRows.length === 0) {
    throw new Error('El archivo Excel está vacío.');
  }

  const startIndex = looksLikeHeaderRow(nonEmptyRows[0] ?? [], [1]) ? 1 : 0;
  const now = Date.now();
  const expenses: Omit<Expense, 'id'>[] = [];

  for (let i = startIndex; i < nonEmptyRows.length; i++) {
    const row = nonEmptyRows[i] ?? [];
    const nombre = toSafeString(row[0]);
    if (!nombre) continue;

    const valor = Math.max(0, parseSafeNumber(row[1], 0));
    expenses.push({
      nombre,
      valor,
      cantidad: 0,
      comment: '',
      updatedAt: now,
    });
  }

  if (expenses.length === 0) {
    throw new Error('No se encontraron gastos válidos en el archivo.');
  }

  return expenses;
}

export async function parseTransactionsFromExcel(file: File): Promise<Transaction[]> {
  const rows = await readFirstSheetMatrix(file);
  const nonEmptyRows = rows.filter((r) => !isRowEmpty(r));
  if (nonEmptyRows.length === 0) {
    throw new Error('El archivo Excel está vacío.');
  }

  const startIndex = looksLikeHeaderRow(nonEmptyRows[0] ?? [], [3, 4, 7]) ? 1 : 0;
  const now = Date.now();
  const transactions: Transaction[] = [];

  for (let i = startIndex; i < nonEmptyRows.length; i++) {
    const row = nonEmptyRows[i] ?? [];
    const name = toSafeString(row[2]);
    if (!name) continue;

    const rawType = toSafeString(row[1]).toLowerCase();
    const type: 'sale' | 'expense' = rawType === 'venta' || rawType === 'sale' ? 'sale' : 'expense';
    const quantity = Math.max(0, parseSafeNumber(row[3], 1));
    const unitCost = parseSafeNumber(row[4], 0);
    const unitPrice = type === 'sale' ? parseSafeNumber(row[5], 0) : undefined;
    const profit = type === 'sale' ? parseSafeNumber(row[6], 0) : undefined;
    const rawTotal = parseSafeNumber(row[7], 0);
    const total = type === 'expense' ? -Math.abs(rawTotal) : rawTotal;
    const comment = toSafeString(row[8]);
    const isCustom = toSafeString(row[9]).toLowerCase().startsWith('s');

    const tx: Transaction = {
      date: parseFlexibleDate(row[0], now),
      type,
      name,
      quantity,
      unitCost,
      total,
      isCustom,
      updatedAt: now,
      ...(unitPrice !== undefined ? { unitPrice } : {}),
      ...(profit !== undefined ? { profit } : {}),
      ...(comment ? { comment } : {}),
    };

    transactions.push(tx);
  }

  if (transactions.length === 0) {
    throw new Error('No se encontraron transacciones válidas en el archivo.');
  }

  return transactions;
}

export interface ImportedSalesBundle {
  sales: Sale[];
}

export async function parseSalesFromExcel(file: File): Promise<ImportedSalesBundle> {
  const { read, utils } = await import('xlsx');
  const buffer = await file.arrayBuffer();
  const data = new Uint8Array(buffer);
  const workbook = read(data, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw new Error('No se encontró hoja en el archivo Excel.');
  const worksheet = workbook.Sheets[sheetName];
  if (!worksheet) throw new Error('Hoja de cálculo inválida.');

  const jsonRaw = utils.sheet_to_json<Record<string, unknown>>(worksheet);
  if (jsonRaw.length === 0) throw new Error('El archivo Excel está vacío.');

  const salesMap = new Map<string, Sale>();
  const now = Date.now();

  for (const row of jsonRaw) {
    const producto = toSafeString(row['Producto']);
    if (!producto) continue;

    const fechaRaw = row['Fecha'];
    const cliente = toSafeString(row['Cliente']) || 'Desconocido';
    const key = `${toSafeString(fechaRaw)}_${cliente}`;

    const quantity = Math.max(0, parseSafeNumber(row['Cantidad'], 0));
    const unitPrice = parseSafeNumber(row['Precio Unit.'], 0);
    const unitCost = parseSafeNumber(row['Costo Unit.'], 0);
    const total = parseSafeNumber(row['Total Item'], unitPrice * quantity);
    const profit = parseSafeNumber(row['Ganancia Item'], (unitPrice - unitCost) * quantity);
    const isCustom = toSafeString(row['Personalizado']).toLowerCase().startsWith('s');

    const item: SaleItem = {
      itemId: generateItemId('imp'),
      productId: 0,
      nombre: producto,
      quantity,
      unitPrice,
      unitCost,
      total,
      profit,
      isCustom,
    };

    let currentSale = salesMap.get(key);
    if (!currentSale) {
      currentSale = {
        date: parseFlexibleDate(fechaRaw, now),
        customerName: cliente,
        total: 0,
        totalProfit: 0,
        items: [],
        updatedAt: now,
      };
      salesMap.set(key, currentSale);
    }

    currentSale.items.push(item);
    currentSale.total += item.total;
    currentSale.totalProfit += item.profit;
  }

  const sales = Array.from(salesMap.values());
  if (sales.length === 0) {
    throw new Error('No se encontraron ventas válidas en el archivo.');
  }

  return { sales };
}
