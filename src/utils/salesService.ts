// src/utils/salesService.ts

import { db } from 'src/utils/db';
import type { Expense, PaymentStatus, Product, Sale, SaleItem, Transaction } from 'src/types/models';
import { generateItemId, recalculateSaleItems, roundMoney } from 'src/utils/calculations';
import { getActiveSettings } from 'src/composables/useSettings';

export interface RecordSaleInput {
  products: Product[];
  saleDate: number;
  customerName: string;
  customerPhone?: string;
  paymentMethod?: string;
  paymentStatus?: PaymentStatus;
  amountPaid?: number;
  trackInventoryStock?: boolean;
}

export interface RecordSaleResult {
  saleId: number;
  itemCount: number;
  sale: Sale;
}

/**
 * Registra una venta agrupada (Sale), sus transacciones individuales enlazadas mediante saleId,
 * descuenta el inventario (si trackInventoryStock está activo) y resetea las cantidades vendidas,
 * todo dentro de una única transacción atómica.
 */
export async function recordSale({
  products,
  saleDate,
  customerName,
  customerPhone,
  paymentMethod,
  paymentStatus = 'paid',
  amountPaid,
  trackInventoryStock,
}: RecordSaleInput): Promise<RecordSaleResult> {
  const productsToRecord = products.filter((p) => p.cantidadVendida && p.cantidadVendida > 0);
  if (productsToRecord.length === 0) {
    throw new Error('No hay ventas para guardar.');
  }

  const shouldDeductStock = trackInventoryStock ?? getActiveSettings().trackInventoryStock;
  const now = Date.now();

  const saleItems: SaleItem[] = productsToRecord.map((p) => {
    const qty = p.cantidadVendida || 0;
    return {
      itemId: generateItemId('sale'),
      productId: p.id ?? 0,
      nombre: p.nombre,
      quantity: qty,
      unitPrice: p.precioVentaUnitario,
      unitCost: p.costoUnitario,
      total: p.precioVentaUnitario * qty,
      profit: (p.precioVentaUnitario - p.costoUnitario) * qty,
      isCustom: !!p.isCustom,
      ...(p.categoryId ? { categoryId: p.categoryId } : {}),
    };
  });

  const totalSaleAmount = saleItems.reduce((acc, item) => acc + item.total, 0);
  const totalSaleProfit = saleItems.reduce((acc, item) => acc + item.profit, 0);

  const cleanPhone = customerPhone?.trim();
  const cleanMethod = paymentMethod?.trim();
  const effectiveStatus: PaymentStatus = paymentStatus || 'paid';
  const effectivePaid =
    effectiveStatus === 'paid'
      ? totalSaleAmount
      : effectiveStatus === 'pending'
        ? 0
        : Math.min(totalSaleAmount, Math.max(0, amountPaid ?? 0));

  const newSale: Sale = {
    date: saleDate,
    customerName: customerName.trim() || 'Desconocido',
    ...(cleanPhone ? { customerPhone: cleanPhone } : {}),
    ...(cleanMethod ? { paymentMethod: cleanMethod } : {}),
    paymentStatus: effectiveStatus,
    amountPaid: roundMoney(effectivePaid),
    total: totalSaleAmount,
    totalProfit: totalSaleProfit,
    items: saleItems,
    updatedAt: now,
  };

  let createdSaleId = 0;

  await db.transaction('rw', db.sales, db.transactions, db.products, async () => {
    createdSaleId = await db.sales.add(newSale);

    const newTransactions: Transaction[] = productsToRecord.map((p) => {
      const qty = p.cantidadVendida || 0;
      return {
        saleId: createdSaleId,
        type: 'sale',
        date: saleDate,
        name: p.nombre,
        quantity: qty,
        unitCost: p.costoUnitario,
        unitPrice: p.precioVentaUnitario,
        profit: (p.precioVentaUnitario - p.costoUnitario) * qty,
        total: p.precioVentaUnitario * qty,
        ...(p.comment ? { comment: p.comment } : {}),
        isCustom: !!p.isCustom,
        ...(p.categoryId ? { categoryId: p.categoryId } : {}),
        updatedAt: now,
      };
    });

    await db.transactions.bulkAdd(newTransactions);

    for (const p of productsToRecord) {
      if (p.id !== undefined && p.id > 0) {
        const soldQty = p.cantidadVendida || 0;
        const nextStock = shouldDeductStock
          ? Math.max(0, (p.cantidadInventario || 0) - soldQty)
          : p.cantidadInventario;

        await db.products.update(p.id, {
          cantidadVendida: 0,
          comment: '',
          cantidadInventario: nextStock,
          updatedAt: now,
        });
      }
    }
  });

  return {
    saleId: createdSaleId,
    itemCount: saleItems.length,
    sale: {
      ...newSale,
      id: createdSaleId,
    },
  };
}

/**
 * Elimina una venta (factura) y únicamente las transacciones de venta asociadas a esa factura.
 * Si el control de stock está activo, repone las unidades vendidas al inventario.
 */
export async function deleteSaleCascade(
  saleId: number,
  restoreStock?: boolean,
): Promise<number> {
  let deletedTransactionsCount = 0;
  const shouldRestoreStock = restoreStock ?? getActiveSettings().trackInventoryStock;
  const now = Date.now();

  await db.transaction('rw', db.sales, db.transactions, db.products, async () => {
    const sale = await db.sales.get(saleId);
    if (!sale) return;

    // 1. Caso principal (v7+): borrar por índice exacto saleId
    const linkedCount = await db.transactions.where('saleId').equals(saleId).delete();
    deletedTransactionsCount += linkedCount;

    // 2. Respaldo seguro para registros antiguos sin saleId
    if (linkedCount === 0 && sale.items.length > 0) {
      const sameDateSales = await db.transactions
        .where('date')
        .equals(sale.date)
        .filter((tx) => tx.type === 'sale' && tx.saleId === undefined)
        .toArray();

      const idsToDelete: number[] = [];
      const remainingItems = [...sale.items];

      for (const tx of sameDateSales) {
        if (tx.id === undefined) continue;
        const matchIdx = remainingItems.findIndex(
          (item) =>
            item.nombre === tx.name &&
            item.quantity === tx.quantity &&
            Math.abs(item.total - tx.total) < 0.001,
        );
        if (matchIdx !== -1) {
          idsToDelete.push(tx.id);
          remainingItems.splice(matchIdx, 1);
        }
      }

      if (idsToDelete.length > 0) {
        await db.transactions.bulkDelete(idsToDelete);
        deletedTransactionsCount += idsToDelete.length;
      }
    }

    // 3. Reponer inventario si el control de stock está activo
    if (shouldRestoreStock) {
      for (const item of sale.items) {
        if (item.productId > 0) {
          const existingProduct = await db.products.get(item.productId);
          if (existingProduct) {
            await db.products.update(item.productId, {
              cantidadInventario: (existingProduct.cantidadInventario || 0) + item.quantity,
              updatedAt: now,
            });
          }
        }
      }
    }

    await db.sales.delete(saleId);
  });

  return deletedTransactionsCount;
}

export interface UpdateSaleInput {
  date: number;
  customerName: string;
  customerPhone?: string;
  paymentMethod?: string;
  items?: SaleItem[];
  trackInventoryStock?: boolean;
}

export interface UpdateSaleResult {
  sale: Sale;
  updatedTransactionsCount: number;
}

/**
 * Actualiza una factura (fecha, cliente, método de pago y opcionalmente ítems)
 * y propaga los cambios de forma atómica a todas sus transacciones unitarias asociadas.
 */
export async function updateSaleCascade(
  saleId: number,
  input: UpdateSaleInput,
): Promise<UpdateSaleResult> {
  const shouldTrackStock = input.trackInventoryStock ?? getActiveSettings().trackInventoryStock;
  const now = Date.now();
  let updatedSale: Sale | null = null;
  let updatedTransactionsCount = 0;

  await db.transaction('rw', db.sales, db.transactions, db.products, async () => {
    const existingSale = await db.sales.get(saleId);
    if (!existingSale) {
      throw new Error('No se encontró la factura que intentas editar.');
    }

    const nextDate = input.date;
    const nextCustomerName = input.customerName.trim() || 'Desconocido';
    const nextCustomerPhone = input.customerPhone?.trim();
    const nextPaymentMethod = input.paymentMethod?.trim();

    // 1. Localizar las transacciones unitarias enlazadas a esta factura
    let linkedTxs = await db.transactions.where('saleId').equals(saleId).toArray();

    // Respaldo seguro para facturas legacy (v6) sin saleId
    if (linkedTxs.length === 0 && existingSale.items.length > 0) {
      const sameDateSales = await db.transactions
        .where('date')
        .equals(existingSale.date)
        .filter((tx) => tx.type === 'sale' && tx.saleId === undefined)
        .toArray();

      const matched: Transaction[] = [];
      const remainingItems = [...existingSale.items];
      for (const tx of sameDateSales) {
        const matchIdx = remainingItems.findIndex(
          (item) =>
            item.nombre === tx.name &&
            item.quantity === tx.quantity &&
            Math.abs(item.total - tx.total) < 0.001,
        );
        if (matchIdx !== -1) {
          matched.push(tx);
          remainingItems.splice(matchIdx, 1);
        }
      }
      linkedTxs = matched;
    }

    // 2. Determinar si se editaron ítems o solo metadatos (fecha/cliente/pago)
    const rawNextItems = input.items && input.items.length > 0 ? input.items : existingSale.items;
    if (rawNextItems.length === 0) {
      throw new Error('La factura debe contener al menos un producto.');
    }

    const { items: nextItems, total: nextTotal, totalProfit: nextTotalProfit } =
      recalculateSaleItems(rawNextItems);

    const itemsChanged =
      nextItems.length !== existingSale.items.length ||
      nextItems.some((item, idx) => {
        const old = existingSale.items[idx];
        if (!old) return true;
        return (
          old.nombre !== item.nombre ||
          old.quantity !== item.quantity ||
          Math.abs(old.unitPrice - item.unitPrice) > 0.0001 ||
          Math.abs(old.unitCost - item.unitCost) > 0.0001
        );
      });

    if (!itemsChanged) {
      // Solo cambió fecha / cliente / pago: actualizamos la fecha y saleId en las transacciones existentes
      for (const tx of linkedTxs) {
        if (tx.id !== undefined) {
          await db.transactions.update(tx.id, {
            date: nextDate,
            saleId,
            updatedAt: now,
          });
          updatedTransactionsCount += 1;
        }
      }
    } else {
      // Cambiaron ítems: preservar comentarios existentes, reemplazar transacciones y ajustar stock
      const commentPool = new Map<string, string[]>();
      for (const tx of linkedTxs) {
        if (tx.comment) {
          const list = commentPool.get(tx.name) ?? [];
          list.push(tx.comment);
          commentPool.set(tx.name, list);
        }
      }

      const oldTxIds = linkedTxs
        .map((tx) => tx.id)
        .filter((id): id is number => typeof id === 'number');
      if (oldTxIds.length > 0) {
        await db.transactions.bulkDelete(oldTxIds);
      }

      const rebuiltTransactions: Transaction[] = nextItems.map((item) => {
        const savedComments = commentPool.get(item.nombre);
        const preservedComment = savedComments?.shift();
        return {
          saleId,
          type: 'sale',
          date: nextDate,
          name: item.nombre,
          quantity: item.quantity,
          unitCost: item.unitCost,
          unitPrice: item.unitPrice,
          profit: item.profit,
          total: item.total,
          isCustom: item.isCustom,
          ...(item.categoryId ? { categoryId: item.categoryId } : {}),
          ...(preservedComment ? { comment: preservedComment } : {}),
          updatedAt: now,
        };
      });

      await db.transactions.bulkAdd(rebuiltTransactions);
      updatedTransactionsCount = rebuiltTransactions.length;

      // Ajustar diferencia de stock si el control de inventario está activo
      if (shouldTrackStock) {
        const stockDeltaByProduct = new Map<number, number>();
        for (const oldItem of existingSale.items) {
          if (oldItem.productId > 0) {
            stockDeltaByProduct.set(
              oldItem.productId,
              (stockDeltaByProduct.get(oldItem.productId) ?? 0) + oldItem.quantity,
            );
          }
        }
        for (const newItem of nextItems) {
          if (newItem.productId > 0) {
            stockDeltaByProduct.set(
              newItem.productId,
              (stockDeltaByProduct.get(newItem.productId) ?? 0) - newItem.quantity,
            );
          }
        }

        for (const [productId, delta] of stockDeltaByProduct.entries()) {
          if (delta === 0) continue;
          const existingProduct = await db.products.get(productId);
          if (existingProduct) {
            await db.products.update(productId, {
              cantidadInventario: Math.max(0, (existingProduct.cantidadInventario || 0) + delta),
              updatedAt: now,
            });
          }
        }
      }
    }

    // 3. Mantener consistencia en estado de pago y monto abonado si el total cambió
    let nextPaymentStatus: PaymentStatus = existingSale.paymentStatus ?? 'paid';
    let nextAmountPaid = existingSale.amountPaid ?? nextTotal;

    if (nextPaymentStatus === 'paid') {
      nextAmountPaid = nextTotal;
    } else {
      nextAmountPaid = roundMoney(Math.min(nextTotal, Math.max(0, nextAmountPaid)));
      if (nextAmountPaid >= nextTotal - 0.005) {
        nextPaymentStatus = 'paid';
        nextAmountPaid = nextTotal;
      } else if (nextAmountPaid <= 0) {
        nextPaymentStatus = 'pending';
        nextAmountPaid = 0;
      } else {
        nextPaymentStatus = 'partial';
      }
    }

    const finalSale: Sale = {
      id: saleId,
      date: nextDate,
      customerName: nextCustomerName,
      ...(nextCustomerPhone ? { customerPhone: nextCustomerPhone } : {}),
      ...(nextPaymentMethod ? { paymentMethod: nextPaymentMethod } : {}),
      paymentStatus: nextPaymentStatus,
      amountPaid: nextAmountPaid,
      total: nextTotal,
      totalProfit: nextTotalProfit,
      items: nextItems,
      updatedAt: now,
    };

    await db.sales.put(finalSale);
    updatedSale = finalSale;
  });

  return {
    sale: updatedSale!,
    updatedTransactionsCount,
  };
}

/**
 * Importa ventas y crea sus transacciones espejo enlazadas por saleId de forma atómica.
 */
export async function importSalesAtomic(
  sales: Sale[],
): Promise<{ salesCount: number; transactionsCount: number }> {
  let transactionsCount = 0;
  const now = Date.now();

  await db.transaction('rw', db.sales, db.transactions, async () => {
    for (const sale of sales) {
      const saleId = await db.sales.add({ ...sale, updatedAt: now });
      const mirroredTransactions: Transaction[] = sale.items.map((item) => ({
        saleId,
        date: sale.date,
        type: 'sale',
        name: item.nombre,
        quantity: item.quantity,
        unitCost: item.unitCost,
        unitPrice: item.unitPrice,
        total: item.total,
        profit: item.profit,
        isCustom: item.isCustom,
        comment: `Importado (Cliente: ${sale.customerName})`,
        updatedAt: now,
      }));
      await db.transactions.bulkAdd(mirroredTransactions);
      transactionsCount += mirroredTransactions.length;
    }
  });

  return {
    salesCount: sales.length,
    transactionsCount,
  };
}

/**
 * Registra gastos seleccionados como transacciones y resetea sus cantidades atómicamente.
 */
export async function recordExpenses(expenses: Expense[], expenseDate: number): Promise<number> {
  const expensesToRecord = expenses.filter((e) => e.cantidad && e.cantidad > 0);
  if (expensesToRecord.length === 0) {
    throw new Error('No hay gastos para guardar.');
  }

  const now = Date.now();

  const newTransactions: Transaction[] = expensesToRecord.map((e) => {
    const qty = e.cantidad || 0;
    return {
      type: 'expense',
      date: expenseDate,
      name: e.nombre,
      quantity: qty,
      unitCost: e.valor,
      total: -Math.abs(e.valor * qty),
      ...(e.comment ? { comment: e.comment } : {}),
      updatedAt: now,
    };
  });

  await db.transaction('rw', db.transactions, db.expenses, async () => {
    await db.transactions.bulkAdd(newTransactions);
    for (const e of expensesToRecord) {
      if (e.id !== undefined) {
        await db.expenses.update(e.id, { cantidad: 0, comment: '', updatedAt: now });
      }
    }
  });

  return newTransactions.length;
}

/**
 * Registra un abono o pago total sobre una venta pendiente (Cuenta por Cobrar / Fiado).
 */
export async function registerSalePayment(
  saleId: number,
  paymentAmount: number,
): Promise<Sale | null> {
  if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
    throw new Error('El monto del abono debe ser mayor a 0.');
  }

  let updatedSale: Sale | null = null;
  const now = Date.now();

  await db.transaction('rw', db.sales, async () => {
    const sale = await db.sales.get(saleId);
    if (!sale) throw new Error('No se encontró la factura.');

    const previousPaid = sale.paymentStatus === 'paid' ? sale.total : Math.max(0, sale.amountPaid ?? 0);
    const nextPaid = roundMoney(Math.min(sale.total, previousPaid + paymentAmount));
    const nextStatus: PaymentStatus = nextPaid >= sale.total - 0.005 ? 'paid' : 'partial';

    await db.sales.update(saleId, {
      amountPaid: nextPaid,
      paymentStatus: nextStatus,
      updatedAt: now,
    });

    updatedSale = {
      ...sale,
      amountPaid: nextPaid,
      paymentStatus: nextStatus,
      updatedAt: now,
    };
  });

  return updatedSale;
}

export interface QuickExpenseInput {
  nombre: string;
  valor: number;
  cantidad?: number;
  date: number;
  comment?: string;
  saveToCatalog?: boolean;
}

/**
 * Registra un gasto puntual directamente en el historial de transacciones
 * (y opcionalmente lo añade al catálogo de gastos frecuentes).
 */
export async function recordQuickExpense(input: QuickExpenseInput): Promise<void> {
  const nombre = input.nombre.trim();
  if (!nombre) throw new Error('El nombre del gasto es requerido.');
  if (!Number.isFinite(input.valor) || input.valor <= 0) {
    throw new Error('El monto del gasto debe ser mayor a 0.');
  }

  const qty = Math.max(1, Math.round(input.cantidad || 1));
  const now = Date.now();

  const tx: Transaction = {
    type: 'expense',
    date: input.date,
    name: nombre,
    quantity: qty,
    unitCost: input.valor,
    total: -Math.abs(input.valor * qty),
    ...(input.comment?.trim() ? { comment: input.comment.trim() } : {}),
    updatedAt: now,
  };

  await db.transaction('rw', db.transactions, db.expenses, async () => {
    await db.transactions.add(tx);
    if (input.saveToCatalog) {
      await db.expenses.add({
        nombre,
        valor: input.valor,
        cantidad: 0,
        comment: '',
        updatedAt: now,
      });
    }
  });
}

