<template>
  <router-view />
</template>

<script setup lang="ts">
import { onMounted } from 'vue';
import { db } from './utils/db';
import type { SoldProduct, Transaction } from './types/models';
import { useTheme } from './composables/useTheme';
import { checkForUpdates } from './utils/versionManager';

const { initTheme } = useTheme();

// --- LÓGICA DE MIGRACIÓN LEGACY v5 ---
async function runMigration() {
  const migrationCompleted = localStorage.getItem('migration-v5-complete');
  if (migrationCompleted) {
    return;
  }

  try {
    const oldSales = await db.soldProducts.toArray();
    if (oldSales.length > 0) {
      const newTransactions: Transaction[] = oldSales.map((sale: SoldProduct) => ({
        type: 'sale',
        date: sale.saleDate,
        name: sale.nombre,
        quantity: sale.cantidadVendida,
        unitCost: sale.costoUnitario,
        unitPrice: sale.precioVentaUnitario,
        profit: sale.ganancia,
        total: sale.precioVentaUnitario * sale.cantidadVendida,
      }));

      await db.transactions.bulkAdd(newTransactions);
    }
    localStorage.setItem('migration-v5-complete', 'true');
  } catch (error) {
    console.error('Error durante la migración de datos:', error);
  }
}

onMounted(() => {
  void runMigration();
  initTheme();
  // Chequeo automático ligero de versiones (respeta Modo Ahorro de Datos)
  void checkForUpdates({ manual: false });
});
</script>
