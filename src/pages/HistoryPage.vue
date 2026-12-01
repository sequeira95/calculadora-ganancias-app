<template>
  <q-page class="q-pa-md">
    <q-card flat>
      <q-card-section class="row items-center justify-between">
        <div class="text-h6" ref="pageTitleRef">Historial de Transacciones</div>
        <div class="q-gutter-sm">
          <q-btn color="primary" icon="upload_file" label="Importar" @click="triggerFileInput">
            <q-tooltip>Cargar historial desde Excel</q-tooltip>
          </q-btn>
          <q-btn
            color="positive"
            icon="download"
            label="Exportar"
            @click="openExportDialog"
            :disable="allTransactions.length === 0"
          />
          <q-btn
            color="negative"
            icon="delete_sweep"
            label="Eliminar"
            @click="openMassDeleteDialog"
            :disable="filteredTransactions.length === 0"
          >
            <q-tooltip>Elimina las transacciones mostradas actualmente</q-tooltip>
          </q-btn>
        </div>
      </q-card-section>

      <q-card-section class="row q-gutter-md items-center">
        <q-input
          ref="searchInputRef"
          v-model="searchTerm"
          label="Buscar por nombre..."
          dense
          filled
          class="col-12 col-sm-3 col-md-3"
          clearable
          @clear="handleSearchClear"
        >
          <template v-slot:prepend><q-icon name="search" /></template>
        </q-input>
        <q-select
          v-model="typeFilter"
          :options="typeOptions"
          label="Tipo"
          dense
          filled
          class="col-12 col-sm-auto col-md-2"
          emit-value
          map-options
        />
        <DatePicker v-model="dateRange.from" label="Desde" dense class="col-auto" />
        <DatePicker v-model="dateRange.to" label="Hasta" dense class="col-auto" />
        <q-btn @click="clearFilters" flat round dense icon="cleaning_services">
          <q-tooltip>Limpiar filtros</q-tooltip>
        </q-btn>
        <input
          type="file"
          ref="fileInput"
          @change="handleHistoryFileUpload"
          class="hidden"
          accept=".xlsx, .xls"
        />
      </q-card-section>

      <q-table
        :rows="filteredTransactions"
        :columns="columns"
        row-key="id"
        flat
        :loading="isLoading"
        no-data-label="No se encontraron transacciones."
        :grid="$q.screen.lt.md"
        card-container-class="justify-center"
        v-model:pagination="pagination"
      >
        <template v-slot:top-right>
          <div class="row q-gutter-xs items-center">
            <span class="kpi-pill kpi-pill--neutral tabular-nums">
              <q-icon name="functions" size="15px" />
              <span>Items:</span>
              <strong>
                ({{ summary.expenseItemCount }} | {{ summary.saleItemCount }} |
                {{ summary.customItemCount }})
              </strong>
              <q-tooltip>Gastos | Ventas | Personalizados</q-tooltip>
            </span>
            <span class="kpi-pill kpi-pill--positive tabular-nums">
              <q-icon name="paid" size="15px" />
              <span>Ganancia Bruta:</span>
              <strong>{{ formatCurrency(summary.standardGrossProfit) }}</strong>
              <q-tooltip>Ganancia de productos estándar (sin personalizados)</q-tooltip>
            </span>
            <span class="kpi-pill kpi-pill--primary tabular-nums">
              <q-icon name="shopping_cart" size="15px" />
              <span>Total Ventas:</span>
              <strong>{{ formatCurrency(summary.standardSales) }}</strong>
              <q-tooltip>Ventas de productos estándar (sin personalizados)</q-tooltip>
            </span>
            <span class="kpi-pill kpi-pill--negative tabular-nums">
              <q-icon name="arrow_downward" size="15px" />
              <span>Total Gastos:</span>
              <strong>{{ formatCurrency(summary.totalExpenses) }}</strong>
            </span>
            <span class="kpi-pill kpi-pill--info tabular-nums">
              <q-icon name="account_balance_wallet" size="15px" />
              <span>Balance Neto:</span>
              <strong>{{ formatCurrency(summary.netBalance) }}</strong>
              <q-tooltip>Ganancia Bruta estándar menos Total Gastos</q-tooltip>
            </span>
            <span class="kpi-pill kpi-pill--accent tabular-nums">
              <q-icon name="star" size="15px" />
              <span>Total Personalizados:</span>
              <strong>{{ formatCurrency(summary.customProfit) }}</strong>
              <q-tooltip>Ganancia acumulada de productos personalizados</q-tooltip>
            </span>
          </div>
        </template>

        <template v-slot:item="props">
          <div class="q-pa-xs col-xs-12 col-sm-6">
            <q-card bordered flat :dark="$q.dark.isActive">
              <q-card-section
                class="row items-center justify-between"
                :class="$q.dark.isActive ? 'bg-grey-9' : 'bg-grey-2'"
              >
                <div class="text-subtitle1 text-weight-bold">{{ formatDate(props.row.date) }}</div>
                <q-btn
                  dense
                  round
                  flat
                  color="negative"
                  icon="delete"
                  @click="openSingleDeleteDialog(props.row.id)"
                />
              </q-card-section>
              <q-separator />
              <q-card-section class="q-gutter-sm">
                <div class="text-h6 text-center q-mb-md">{{ props.row.name }}</div>
                <div class="row justify-between items-center">
                  <span class="text-caption text-grey">Tipo:</span>
                  <q-chip
                    dense
                    :color="props.row.type === 'sale' ? 'positive' : 'negative'"
                    text-color="white"
                    :label="props.row.type === 'sale' ? 'Venta' : 'Gasto'"
                  />
                </div>
                <div class="row justify-between">
                  <span class="text-caption text-grey">Cantidad:</span>
                  <span class="text-weight-medium">{{ props.row.quantity }}</span>
                </div>
                <div v-if="props.row.comment" class="row justify-between">
                  <span class="text-caption text-grey">Comentario:</span>
                  <span
                    class="text-italic"
                    :class="$q.dark.isActive ? 'text-grey-4' : 'text-grey-8'"
                    >{{ props.row.comment }}</span
                  >
                </div>
                <div v-if="props.row.type === 'sale'" class="row justify-between text-positive">
                  <span class="text-caption">Ganancia:</span>
                  <span class="text-weight-bold">{{ formatCurrency(props.row.profit || 0) }}</span>
                </div>
                <div
                  class="row justify-between text-weight-bold"
                  :class="props.row.type === 'expense' ? 'text-negative' : ''"
                >
                  <span class="text-caption">Monto Total:</span>
                  <span>{{ formatCurrency(props.row.total) }}</span>
                </div>
              </q-card-section>
            </q-card>
          </div>
        </template>

        <template v-slot:body-cell-type="props">
          <q-td :props="props">
            <q-chip
              dense
              size="sm"
              :color="props.row.type === 'sale' ? 'positive' : 'negative'"
              text-color="white"
              :label="props.row.type === 'sale' ? 'Venta' : 'Gasto'"
            />
          </q-td>
        </template>
        <template v-slot:body-cell-total="props">
          <q-td
            :props="props"
            :class="props.row.type === 'expense' ? 'text-negative' : 'text-weight-bold'"
          >
            {{ formatCurrency(props.row.total) }}
          </q-td>
        </template>
        <template v-slot:body-cell-comment="props">
          <q-td :props="props">
            <span v-if="props.row.comment" class="text-italic">{{ props.row.comment }}</span>
            <span v-else class="text-grey-5">—</span>
          </q-td>
        </template>
        <template v-slot:body-cell-profit="props">
          <q-td :props="props" :class="props.row.type === 'sale' ? 'text-positive' : ''">
            {{ props.row.type === 'sale' ? formatCurrency(props.row.profit || 0) : '—' }}
          </q-td>
        </template>
        <template v-slot:body-cell-actions="props">
          <q-td :props="props">
            <q-btn
              dense
              round
              flat
              color="negative"
              icon="delete"
              @click="openSingleDeleteDialog(props.row.id)"
            />
          </q-td>
        </template>
      </q-table>
    </q-card>

    <q-dialog v-model="isConfirmSingleDeleteVisible">
      <q-card>
        <q-card-section class="row items-center">
          <q-avatar icon="warning" color="negative" text-color="white" />
          <span class="q-ml-sm">¿Estás seguro de que quieres eliminar esta transacción?</span>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat label="Cancelar" v-close-popup />
          <q-btn flat label="Eliminar" color="negative" @click="confirmSingleDelete" />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <q-dialog v-model="isConfirmMassDeleteVisible">
      <q-card>
        <q-card-section class="row items-center">
          <q-avatar icon="warning" color="negative" text-color="white" />
          <span class="q-ml-sm">{{ massDeleteMessage }}</span>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat label="Cancelar" v-close-popup />
          <q-btn flat label="Sí, Eliminar" color="negative" @click="confirmMassDelete" />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <q-dialog v-model="isConfirmExportVisible">
      <q-card>
        <q-card-section class="row items-center">
          <q-avatar icon="download" color="positive" text-color="white" />
          <span class="q-ml-sm"
            >Se exportarán las {{ filteredTransactions.length }} transacciones mostradas
            actualmente.</span
          >
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat label="Cancelar" v-close-popup />
          <q-btn flat label="Sí, Exportar" color="positive" @click="confirmExport" />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script setup lang="ts">
import { ref, onMounted, computed, watch } from 'vue';
import { useQuasar, type QTableProps, type QInput } from 'quasar';
import { db } from 'src/utils/db';
import type { Transaction } from 'src/types/models';
import DatePicker from 'src/components/DatePicker.vue';
import { showSuccessNotification, showErrorNotification } from 'src/utils/notifications';
import { exportToExcel as exportUtil } from 'src/utils/excelExporter';
import { parseTransactionsFromExcel } from 'src/utils/excelImporter';
import { isWithinDateRange, summarizeTransactions } from 'src/utils/calculations';
import { formatCurrency, formatDate } from 'src/utils/formatters';

const $q = useQuasar();

// --- ESTADO ---
const isLoading = ref(true);
const allTransactions = ref<Transaction[]>([]);
const startOfMonth = new Date();
startOfMonth.setDate(1);
startOfMonth.setHours(0, 0, 0, 0);
const dateRange = ref<{ from: number | null; to: number | null }>({
  from: startOfMonth.getTime(),
  to: null,
});
const searchTerm = ref('');
const typeFilter = ref('all'); // 'all', 'sale', 'expense'
const typeOptions = [
  { label: 'Todos', value: 'all' },
  { label: 'Ventas', value: 'sale' },
  { label: 'Gastos', value: 'expense' },
];
const pagination = ref({
  sortBy: 'desc',
  descending: false,
  page: 1,
  rowsPerPage: 10,
});
const pageTitleRef = ref<HTMLElement | null>(null);

const isConfirmSingleDeleteVisible = ref(false);
const isConfirmMassDeleteVisible = ref(false);
const isConfirmExportVisible = ref(false);
const transactionToDeleteId = ref<number | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);
const searchInputRef = ref<QInput | null>(null);

// --- OBTENCIÓN DE DATOS ---
async function loadTransactionsFromDB() {
  isLoading.value = true;
  try {
    allTransactions.value = await db.transactions.orderBy('date').reverse().toArray();
  } catch {
    showErrorNotification('Error al cargar el historial de transacciones.');
  } finally {
    isLoading.value = false;
  }
}
onMounted(() => {
  void loadTransactionsFromDB();
});

watch(
  () => pagination.value.page,
  () => {
    if (pageTitleRef.value) {
      pageTitleRef.value.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  },
);

// --- LÓGICA DE FILTRADO Y COMPUTADAS ---
const filteredTransactions = computed(() => {
  const term = searchTerm.value.trim().toLowerCase();
  return allTransactions.value.filter((tx) => {
    const inRange = isWithinDateRange(tx.date, dateRange.value.from, dateRange.value.to);
    const matchesSearch = !term || tx.name.toLowerCase().includes(term);
    const matchesType = typeFilter.value === 'all' || tx.type === typeFilter.value;
    return inRange && matchesSearch && matchesType;
  });
});

const summary = computed(() => summarizeTransactions(filteredTransactions.value));

const massDeleteMessage = computed(() => {
  const count = filteredTransactions.value.length;
  return `Se eliminarán ${count} transacciones basadas en los filtros actuales. Esta acción no se puede deshacer. ¿Continuar?`;
});

function clearFilters() {
  dateRange.value = { from: null, to: null };
  searchTerm.value = '';
  typeFilter.value = 'all';
}

function handleSearchClear() {
  searchTerm.value = '';
  if (searchInputRef.value) {
    setTimeout(() => {
      searchInputRef.value?.$el.querySelector('input')?.focus();
    }, 50);
  }
}

// --- MANEJO DE DIÁLOGOS (ELIMINAR) ---
function openSingleDeleteDialog(id: number | undefined) {
  if (id) {
    transactionToDeleteId.value = id;
    isConfirmSingleDeleteVisible.value = true;
  }
}

async function confirmSingleDelete() {
  if (!transactionToDeleteId.value) return;
  try {
    await db.transactions.delete(transactionToDeleteId.value);
    await loadTransactionsFromDB();
    showSuccessNotification('Transacción eliminada con éxito.');
  } catch {
    showErrorNotification('Error al eliminar la transacción.');
  } finally {
    isConfirmSingleDeleteVisible.value = false;
    transactionToDeleteId.value = null;
  }
}

function openMassDeleteDialog() {
  if (filteredTransactions.value.length > 0) {
    isConfirmMassDeleteVisible.value = true;
  } else {
    showErrorNotification('No hay transacciones para eliminar con los filtros actuales.');
  }
}

async function confirmMassDelete() {
  const idsToDelete = filteredTransactions.value
    .map((tx) => tx.id)
    .filter((id): id is number => typeof id === 'number');
  try {
    await db.transactions.bulkDelete(idsToDelete);
    await loadTransactionsFromDB();
    showSuccessNotification(`${idsToDelete.length} transacciones eliminadas con éxito.`);
  } catch {
    showErrorNotification('Error al eliminar las transacciones.');
  } finally {
    isConfirmMassDeleteVisible.value = false;
  }
}

// --- MANEJO DE DIÁLOGOS (EXPORTAR) ---
function openExportDialog() {
  if (filteredTransactions.value.length > 0) {
    isConfirmExportVisible.value = true;
  } else {
    showErrorNotification('No hay transacciones para exportar con los filtros actuales.');
  }
}

async function confirmExport() {
  const dataToExport = filteredTransactions.value.map((tx) => ({
    fecha: formatDate(tx.date),
    tipo: tx.type === 'sale' ? 'Venta' : 'Gasto',
    nombre: tx.name,
    cantidad: tx.quantity,
    costo_unitario: tx.unitCost,
    precio_venta_unitario: tx.type === 'sale' ? tx.unitPrice : '',
    ganancia: tx.type === 'sale' ? tx.profit : '',
    total: tx.total,
    comentario: tx.comment || '',
    personalizado: tx.isCustom ? 'Si' : 'No',
  }));
  await exportUtil({ data: dataToExport, fileName: 'HistorialTransacciones' });
  isConfirmExportVisible.value = false;
}

// --- IMPORTACIÓN ---
function triggerFileInput() {
  fileInput.value?.click();
}

async function handleHistoryFileUpload(event: Event) {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  if (!file) return;
  isLoading.value = true;
  try {
    const transactionsToSave = await parseTransactionsFromExcel(file);
    await db.transactions.bulkAdd(transactionsToSave);
    await loadTransactionsFromDB();
    showSuccessNotification(`Éxito: ${transactionsToSave.length} transacciones importadas.`);
  } catch (error) {
    showErrorNotification(`Error: ${error instanceof Error ? error.message : 'Desconocido'}`);
  } finally {
    isLoading.value = false;
    if (target) target.value = '';
  }
}

// --- COLUMNAS DE LA TABLA ---
const columns: QTableProps['columns'] = [
  {
    name: 'date',
    label: 'Fecha',
    field: 'date',
    format: (val: number) => formatDate(val),
    sortable: true,
    align: 'left',
  },
  { name: 'type', label: 'Tipo', field: 'type', sortable: true, align: 'center' },
  {
    name: 'name',
    label: 'Nombre',
    field: 'name',
    sortable: true,
    align: 'left',
    style: 'width: 300px',
  },
  { name: 'quantity', label: 'Cant.', field: 'quantity', sortable: true, align: 'center' },
  {
    name: 'comment',
    label: 'Comentario',
    field: 'comment',
    sortable: false,
    align: 'left',
    style: 'max-width: 200px; white-space: normal;',
  },
  { name: 'profit', label: 'Ganancia', field: 'profit', sortable: true, align: 'right' },
  { name: 'total', label: 'Monto Total', field: 'total', sortable: true, align: 'right' },
  { name: 'actions', label: 'Acciones', field: 'actions', align: 'center' },
];
</script>

<style>
.hidden {
  display: none;
}
</style>
