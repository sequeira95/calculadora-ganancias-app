// src/utils/db.ts

import Dexie, { type Table } from 'dexie';
import type {
  CashClosing,
  Customer,
  Expense,
  Product,
  Sale,
  SoldProduct,
  Transaction,
} from 'src/types/models';

class AppDatabase extends Dexie {
  public products!: Table<Product, number>;
  public soldProducts!: Table<SoldProduct, number>; // Se mantiene para migración legacy v5
  public expenses!: Table<Expense, number>;
  public transactions!: Table<Transaction, number>;
  public sales!: Table<Sale, number>;
  public customers!: Table<Customer, number>;
  public cashClosings!: Table<CashClosing, number>;

  public constructor() {
    super('ProductDatabaseQuasar');

    // Versión 8: Directorio de Clientes y Cierres / Arqueos de Caja
    this.version(8).stores({
      products: '++id, nombre, updatedAt',
      soldProducts: '++id, saleDate',
      expenses: '++id, nombre, updatedAt',
      transactions: '++id, date, type, saleId, updatedAt',
      sales: '++id, date, customerName, updatedAt',
      customers: '++id, name, phone, updatedAt',
      cashClosings: '++id, date, closedAt, updatedAt',
    });

    // Versión 7: índice saleId en transactions para borrado seguro en cascada
    this.version(7)
      .stores({
        products: '++id, nombre, updatedAt',
        soldProducts: '++id, saleDate',
        expenses: '++id, nombre, updatedAt',
        transactions: '++id, date, type, saleId, updatedAt',
        sales: '++id, date, customerName, updatedAt',
      })
      .upgrade(async (tx) => {
        const salesTable = tx.table<Sale, number>('sales');
        const transactionsTable = tx.table<Transaction, number>('transactions');

        const existingSales = await salesTable.toArray();
        if (existingSales.length === 0) return;

        const salesByDate = new Map<number, Sale[]>();
        for (const sale of existingSales) {
          const list = salesByDate.get(sale.date) ?? [];
          list.push(sale);
          salesByDate.set(sale.date, list);
        }

        const allSaleTransactions = await transactionsTable
          .where('type')
          .equals('sale')
          .toArray();

        for (const trans of allSaleTransactions) {
          if (trans.saleId !== undefined || trans.id === undefined) continue;
          const matchingSales = salesByDate.get(trans.date);
          if (!matchingSales) continue;

          if (matchingSales.length === 1 && matchingSales[0]?.id !== undefined) {
            await transactionsTable.update(trans.id, { saleId: matchingSales[0].id });
          } else {
            const candidate = matchingSales.find(
              (sale) =>
                sale.id !== undefined &&
                sale.items.some(
                  (item) =>
                    item.nombre === trans.name &&
                    item.quantity === trans.quantity &&
                    Math.abs(item.total - trans.total) < 0.001,
                ),
            );
            if (candidate?.id !== undefined) {
              await transactionsTable.update(trans.id, { saleId: candidate.id });
            }
          }
        }
      });

    // Versiones anteriores mantenidas para actualización segura de usuarios actuales
    this.version(6).stores({
      products: '++id, nombre',
      soldProducts: '++id, saleDate',
      expenses: '++id, nombre',
      transactions: '++id, date, type',
      sales: '++id, date, customerName',
    });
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
