// src/utils/db.ts

import Dexie, { type Table } from 'dexie';
// 1. Importa 'Transaction' y mantén 'SoldProduct' temporalmente
import type { Product, SoldProduct, Expense, Transaction, Sale } from 'src/types/models';

class AppDatabase extends Dexie {
  public products!: Table<Product, number>;
  public soldProducts!: Table<SoldProduct, number>; // Se mantiene para migración
  public expenses!: Table<Expense, number>;
  public transactions!: Table<Transaction, number>; // 2. Declara la nueva tabla
  public sales!: Table<Sale, number>; // Nueva tabla para historial de ventas

  public constructor() {
    super('ProductDatabaseQuasar');
    // 4. Nueva versión con tabla de ventas
    this.version(6).stores({
      products: '++id, nombre',
      soldProducts: '++id, saleDate',
      expenses: '++id, nombre',
      transactions: '++id, date, type',
      sales: '++id, date, customerName', // Indices para búsquedas
    });
    // Mantenemos las versiones anteriores para una actualización segura
    this.version(5).stores({
      products: '++id, nombre',
      soldProducts: '++id, saleDate',
      expenses: '++id, nombre',
      transactions: '++id, date, type',
    });
    this.version(4).stores({
      products: '++id, nombre',
      soldProducts: '++id, saleDate',
      expenses: '++id, nombre',
    });
    this.version(3).stores({
      products: '++id, nombre',
      soldProducts: '++id, saleDate',
    });
  }
}

export const db = new AppDatabase();
