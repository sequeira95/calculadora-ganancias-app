<template>
  <q-page class="q-pa-md">
    <q-card flat>
      <q-card-section class="row items-center justify-between">
        <div class="text-h6" ref="pageTitleRef">Historial de Ventas (Facturas)</div>
        <div class="q-gutter-sm">
          <div class="q-gutter-sm">
            <q-btn color="primary" icon="upload_file" label="Importar" @click="triggerFileInput">
              <q-tooltip>Cargar ventas desde Excel</q-tooltip>
            </q-btn>
            <q-btn
              color="positive"
              icon="download"
              label="Exportar"
              @click="exportSales"
              :disable="filteredSales.length === 0"
            >
              <q-tooltip>Exportar ventas visible</q-tooltip>
            </q-btn>
          </div>
        </div>
      </q-card-section>

      <q-card-section class="row q-gutter-md items-center">
        <q-input
          v-model="searchTerm"
          label="Buscar por cliente..."
          dense
          filled
          class="col-12 col-sm-4"
          clearable
          debounce="300"
        >
          <template v-slot:prepend><q-icon name="search" /></template>
        </q-input>
        <DatePicker v-model="dateRange.from" label="Desde" dense class="col-auto" />
        <DatePicker v-model="dateRange.to" label="Hasta" dense class="col-auto" />
        <q-btn flat round dense icon="cleaning_services" @click="clearFilters">
          <q-tooltip>Limpiar filtros</q-tooltip>
        </q-btn>
        <input
          type="file"
          ref="fileInput"
          @change="handleFileUpload"
          class="hidden"
          accept=".xlsx, .xls"
        />
      </q-card-section>

      <q-table
        :rows="filteredSales"
        :columns="columns"
        row-key="id"
        flat
        :loading="isLoading"
        no-data-label="No se encontraron ventas."
        :grid="$q.screen.lt.md"
        card-container-class="justify-center"
        v-model:pagination="pagination"
      >
        <template v-slot:top>
          <div class="full-width row justify-between items-center q-mb-md">
            <div class="text-subtitle2 text-grey-7">Resumen de lo filtrado:</div>
            <div class="row q-gutter-sm">
              <q-chip size="sm" icon="receipt" color="primary" text-color="white">
                <span class="text-weight-light q-mr-xs">Facturas:</span>
                <span class="text-weight-bold">{{ filteredSales.length }}</span>
              </q-chip>
              <q-chip size="sm" icon="attach_money" color="positive" text-color="white">
                <span class="text-weight-light q-mr-xs">Venta Total:</span>
                <span class="text-weight-bold">{{ formatCurrency(totalSalesAmount) }}</span>
              </q-chip>
              <q-chip size="sm" icon="trending_up" color="accent" text-color="white">
                <span class="text-weight-light q-mr-xs">Ganancia:</span>
                <span class="text-weight-bold">{{ formatCurrency(totalSalesProfit) }}</span>
              </q-chip>
            </div>
          </div>
        </template>

        <template v-slot:item="props">
          <div class="q-pa-xs col-xs-12 col-sm-6 col-md-4">
            <q-card bordered flat>
              <q-card-section class="row items-center justify-between">
                <div class="text-subtitle1 text-weight-bold">{{ formatDate(props.row.date) }}</div>
                <div
                  class="bg-primary text-white q-px-sm rounded-borders row items-center no-wrap"
                  style="max-width: 50%; padding-top: 2px; padding-bottom: 2px"
                >
                  <q-icon name="person" size="xs" class="q-mr-xs" />
                  <div
                    class="text-weight-bold"
                    style="
                      font-size: 0.75rem;
                      line-height: 1.1;
                      display: -webkit-box;
                      -webkit-line-clamp: 2;
                      line-clamp: 2;
                      -webkit-box-orient: vertical;
                      overflow: hidden;
                    "
                  >
                    {{ props.row.customerName }}
                  </div>
                </div>
              </q-card-section>
              <q-separator />
              <q-card-section class="q-gutter-sm">
                <div class="row justify-between">
                  <span class="text-caption text-grey">Total Venta:</span>
                  <span class="text-weight-bold text-h5">{{
                    formatCurrency(props.row.total)
                  }}</span>
                </div>
                <div class="row justify-between">
                  <span class="text-caption text-grey">Ganancia:</span>
                  <span class="text-weight-medium text-positive text-h6">{{
                    formatCurrency(props.row.totalProfit)
                  }}</span>
                </div>
              </q-card-section>
              <q-card-actions align="right">
                <q-btn
                  flat
                  round
                  color="primary"
                  icon="visibility"
                  @click="openSaleDetails(props.row)"
                >
                  <q-tooltip>Ver Detalles</q-tooltip>
                </q-btn>
                <q-btn
                  flat
                  round
                  color="negative"
                  icon="delete"
                  @click="openDeleteDialog(props.row.id)"
                >
                  <q-tooltip>Eliminar</q-tooltip>
                </q-btn>
              </q-card-actions>
            </q-card>
          </div>
        </template>
        <template v-slot:body-cell-actions="props">
          <q-td :props="props">
            <q-btn
              dense
              round
              flat
              color="primary"
              icon="visibility"
              @click="openSaleDetails(props.row)"
            >
              <q-tooltip>Ver Detalles</q-tooltip>
            </q-btn>
            <q-btn
              dense
              round
              flat
              color="negative"
              icon="delete"
              @click="openDeleteDialog(props.row.id)"
            />
          </q-td>
        </template>
      </q-table>
    </q-card>

    <!-- Dialogo Detalles -->
    <q-dialog v-model="isDetailsVisible">
      <q-card style="width: 100%; max-width: 600px">
        <q-card-section class="row items-center justify-between">
          <div class="text-h6">Detalle de Venta</div>
          <q-btn icon="close" flat round dense v-close-popup />
        </q-card-section>
        <q-separator />
        <q-card-section v-if="selectedSale">
          <div class="row q-mb-md">
            <div class="col-6">
              <div class="text-caption text-grey">Cliente</div>
              <div class="text-subtitle1">{{ selectedSale.customerName }}</div>
            </div>
            <div class="col-6 text-right">
              <div class="text-caption text-grey">Fecha</div>
              <div class="text-subtitle1">{{ formatDate(selectedSale.date) }}</div>
            </div>
          </div>

          <q-markup-table flat dense bordered>
            <thead>
              <tr>
                <th class="text-left">Producto</th>
                <th class="text-center">Cant.</th>
                <th class="text-right">Precio Unit.</th>
                <th class="text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in selectedSale.items" :key="item.productId">
                <td>
                  {{ item.nombre }}
                  <span v-if="item.isCustom" class="text-caption text-accent">(Custom)</span>
                </td>
                <td class="text-center">{{ item.quantity }}</td>
                <td class="text-right">{{ formatCurrency(item.unitPrice) }}</td>
                <td class="text-right">{{ formatCurrency(item.total) }}</td>
              </tr>
            </tbody>
          </q-markup-table>

          <div class="row justify-end q-mt-md">
            <div class="text-h6">Total: {{ formatCurrency(selectedSale.total) }}</div>
          </div>
        </q-card-section>
      </q-card>
    </q-dialog>

    <!-- Confirmar Borrado -->
    <q-dialog v-model="isDeleteConfirmVisible">
      <q-card>
        <q-card-section class="row items-center">
          <q-avatar icon="warning" color="negative" text-color="white" />
          <span class="q-ml-sm"
            >¿Eliminar esta venta del historial? (No afectará las transacciones
            individuales/ganancias globales)</span
          >
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat label="Cancelar" v-close-popup />
          <q-btn flat label="Eliminar" color="negative" @click="confirmDelete" />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue';
import { date as qDate, type QTableProps, useQuasar } from 'quasar';
import { read, utils } from 'xlsx';
import { db } from 'src/utils/db';
import type { Sale, Transaction, SaleItem } from 'src/types/models';
import DatePicker from 'src/components/DatePicker.vue';
import { showSuccessNotification, showErrorNotification } from 'src/utils/notifications';
import { exportToExcel } from 'src/utils/excelExporter';

const $q = useQuasar();
const isLoading = ref(true);
const allSales = ref<Sale[]>([]);
const searchTerm = ref('');
const startOfMonth = new Date();
startOfMonth.setDate(1);
startOfMonth.setHours(0, 0, 0, 0);

const dateRange = ref<{ from: number | null; to: number | null }>({
  from: startOfMonth.getTime(),
  to: null,
});

const isDetailsVisible = ref(false);
const selectedSale = ref<Sale | null>(null);
const pagination = ref({
  sortBy: 'desc',
  descending: false,
  page: 1,
  rowsPerPage: 10,
});
const pageTitleRef = ref<HTMLElement | null>(null);

const isDeleteConfirmVisible = ref(false);
const saleToDeleteId = ref<number | null>(null);

watch(
  () => pagination.value.page,
  () => {
    if (pageTitleRef.value) {
      pageTitleRef.value.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  },
);

async function loadSales() {
  isLoading.value = true;
  allSales.value = await db.sales.orderBy('date').reverse().toArray();
  isLoading.value = false;
}

onMounted(loadSales);

const filteredSales = computed(() => {
  return allSales.value.filter((sale) => {
    const from = !dateRange.value.from || sale.date >= dateRange.value.from;
    const to = !dateRange.value.to || sale.date <= dateRange.value.to + 86400000 - 1;
    const search =
      !searchTerm.value || sale.customerName.toLowerCase().includes(searchTerm.value.toLowerCase());
    return from && to && search;
  });
});

const totalSalesAmount = computed(() => {
  return filteredSales.value.reduce((acc, sale) => acc + sale.total, 0);
});

const totalSalesProfit = computed(() => {
  return filteredSales.value.reduce((acc, sale) => acc + sale.totalProfit, 0);
});

function clearFilters() {
  dateRange.value = { from: null, to: null };
  searchTerm.value = '';
}

function openSaleDetails(sale: Sale) {
  selectedSale.value = sale;
  isDetailsVisible.value = true;
}

function openDeleteDialog(id: number) {
  saleToDeleteId.value = id;
  isDeleteConfirmVisible.value = true;
}

async function confirmDelete() {
  if (saleToDeleteId.value) {
    try {
      // 1. Get the sale to find its date
      const sale = await db.sales.get(saleToDeleteId.value);

      if (sale) {
        // 2. Delete transactions with that date (cascading delete)
        await db.transactions.where('date').equals(sale.date).delete();
      }

      // 3. Delete the sale itself
      await db.sales.delete(saleToDeleteId.value);

      showSuccessNotification('Venta y transacciones eliminadas.');
      await loadSales();
    } catch {
      showErrorNotification('Error al eliminar venta.');
    } finally {
      isDeleteConfirmVisible.value = false;
    }
  }
}

// --- IMPORT / EXPORT ---
const fileInput = ref<HTMLInputElement | null>(null);

function triggerFileInput() {
  fileInput.value?.click();
}

async function exportSales() {
  if (filteredSales.value.length === 0) {
    showErrorNotification('No hay ventas para exportar.');
    return;
  }

  // Aplanar datos: 1 fila por ítem, repitiendo datos de la cabecera (Venta)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const flatData: any[] = [];

  filteredSales.value.forEach((sale) => {
    sale.items.forEach((item) => {
      flatData.push({
        Fecha: formatDate(sale.date),
        Cliente: sale.customerName,
        'Total Factura': sale.total,
        'Ganancia Factura': sale.totalProfit,
        Producto: item.nombre,
        Cantidad: item.quantity,
        'Precio Unit.': item.unitPrice,
        'Costo Unit.': item.unitCost,
        'Total Item': item.total,
        'Ganancia Item': item.profit,
        Personalizado: item.isCustom ? 'Si' : 'No',
      });
    });
  });

  await exportToExcel({
    data: flatData,
    fileName: 'HistorialVentas_Facturas',
    worksheetName: 'Ventas',
  });
}

interface RawExcelRow {
  Fecha: string; // DD/MM/YYYY HH:MM
  Cliente: string;
  Producto: string;
  Cantidad: number;
  'Precio Unit.': number;
  'Costo Unit.': number;
  'Total Item': number;
  'Ganancia Item': number;
  Personalizado: string; // Si/No
}

function parseDateStr(dateStr: string): number {
  // Intentar parsear DD/MM/YYYY HH:mm o DD/MM/YYYY
  if (!dateStr) return Date.now();
  // Asumimos formato local que viene del Excel exportado: DD/MM/YYYY HH:mm
  const parts = dateStr.split(' ');
  const datePart = parts[0];
  if (!datePart) return Date.now();

  const dateParts = datePart.split('/');
  const timeParts = (parts[1] || '00:00').split(':');

  if (dateParts.length === 3) {
    const day = parseInt(dateParts[0] || '1', 10);
    const month = parseInt(dateParts[1] || '1', 10) - 1;
    const year = parseInt(dateParts[2] || '1970', 10);
    const hour = parseInt(timeParts[0] || '0', 10);
    const min = parseInt(timeParts[1] || '0', 10);
    return new Date(year, month, day, hour, min).getTime();
  }
  return Date.now();
}

function handleFileUpload(event: Event) {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  if (!file) return;

  isLoading.value = true;
  const reader = new FileReader();

  reader.onload = async (e: ProgressEvent<FileReader>) => {
    try {
      const data = new Uint8Array(e.target?.result as ArrayBuffer);
      const workbook = read(data, { type: 'array' });
      const sheetName = workbook.SheetNames[0];
      if (!sheetName) throw new Error('No se encontró hoja en Excel');
      const worksheet = workbook.Sheets[sheetName];
      if (!worksheet) throw new Error('Hoja de cálculo inválida');

      const jsonRaw: RawExcelRow[] = utils.sheet_to_json(worksheet);

      if (jsonRaw.length === 0) throw new Error('Excel vacío');

      // Agrupar por Fecha + Cliente para reconstruir Sales
      const salesMap = new Map<string, Sale>();

      // Necesitamos asegurar un timestamp único por grupo si vinieron del mismo Excel
      // Usamos la fecha string como clave
      const salesPayload: Sale[] = [];
      const transactionsPayload: Transaction[] = [];

      for (const row of jsonRaw) {
        const key = `${row.Fecha}_${row.Cliente}`;

        // Reconstruir Item
        const item: SaleItem = {
          productId: 0, // No tenemos ID de producto original, no es crítico para historial
          nombre: row.Producto,
          quantity: row.Cantidad,
          unitPrice: row['Precio Unit.'],
          unitCost: row['Costo Unit.'],
          total: row['Total Item'],
          profit: row['Ganancia Item'],
          isCustom: (row.Personalizado || '').toLowerCase() === 'si',
        };

        if (!salesMap.has(key)) {
          // Nueva Venta detectada
          const ts = parseDateStr(row.Fecha);
          const newSale: Sale = {
            date: ts,
            customerName: row.Cliente,
            total: 0, // Se calculará sumando items
            totalProfit: 0,
            items: [],
          };
          salesMap.set(key, newSale);
        }

        const currentSale = salesMap.get(key)!;
        currentSale.items.push(item);
        currentSale.total += item.total;
        currentSale.totalProfit += item.profit;

        // Crear Transacción espejo (para estadísticas globales)
        const newTrans: Transaction = {
          date: currentSale.date, // Usar misma fecha
          type: 'sale',
          name: item.nombre,
          quantity: item.quantity,
          unitCost: item.unitCost,
          unitPrice: item.unitPrice,
          total: item.total,
          profit: item.profit,
          isCustom: item.isCustom,
          comment: `Importado (Cliente: ${row.Cliente})`,
        };
        transactionsPayload.push(newTrans);
      }

      salesPayload.push(...salesMap.values());

      // Guardar todo
      await db.sales.bulkAdd(salesPayload);
      await db.transactions.bulkAdd(transactionsPayload);

      showSuccessNotification(
        `Importadas ${salesPayload.length} ventas y ${transactionsPayload.length} transacciones.`,
      );
      await loadSales();
    } catch (err) {
      console.error(err);
      showErrorNotification('Error al importar ventas.');
    } finally {
      isLoading.value = false;
      if (target) target.value = '';
    }
  };

  reader.readAsArrayBuffer(file);
}

function formatDate(ts: number) {
  return qDate.formatDate(ts, 'DD/MM/YYYY HH:mm');
}

function formatCurrency(val: number) {
  return new Intl.NumberFormat('es-VE', { style: 'decimal', minimumFractionDigits: 2 }).format(val);
}

const columns: QTableProps['columns'] = [
  {
    name: 'date',
    label: 'Fecha',
    field: 'date',
    format: formatDate,
    sortable: true,
    align: 'left',
  },
  { name: 'customer', label: 'Cliente', field: 'customerName', sortable: true, align: 'left' },
  {
    name: 'totalProfit',
    label: 'Ganancia',
    field: 'totalProfit',
    format: formatCurrency,
    sortable: true,
    align: 'right',
  },
  {
    name: 'total',
    label: 'Total Venta',
    field: 'total',
    format: formatCurrency,
    sortable: true,
    align: 'right',
  },
  { name: 'actions', label: 'Acciones', field: 'actions', align: 'center' },
];
</script>
