<template>
  <q-page class="q-pa-md">
    <q-card class="q-mb-md" flat>
      <q-card-section class="row justify-between items-center q-gutter-y-md">
        <div class="col-12 col-md-5 row q-col-gutter-sm">
          <div class="col-12 col-sm-7">
            <q-input
              ref="searchInputRef"
              outlined
              dense
              debounce="300"
              v-model="searchTerm"
              placeholder="Buscar producto..."
              clearable
              @clear="handleSearchClear"
            >
              <template v-slot:prepend>
                <q-icon name="search" />
              </template>
            </q-input>
          </div>
          <div class="col-12 col-sm-5">
            <q-select
              v-model="categoryFilter"
              :options="categoryFilterOptions"
              label="Categoría"
              outlined
              dense
              emit-value
              map-options
            />
          </div>
        </div>
        <div class="col-12 col-md-auto row justify-end">
          <div :class="['q-gutter-sm', $q.screen.lt.sm ? 'column full-width' : 'row']">
            <q-btn
              :class="{ 'full-width': $q.screen.lt.sm }"
              label="Cargar Excel"
              color="primary"
              icon="upload_file"
              @click="triggerFileInput"
            />
            <q-btn
              :class="{ 'full-width': $q.screen.lt.sm }"
              label="Añadir Producto"
              color="secondary"
              icon="add"
              @click="openProductForm()"
            />

            <q-btn-dropdown
              :class="{ 'full-width': $q.screen.lt.sm }"
              color="grey-7"
              icon="more_vert"
            >
              <q-list>
                <q-item
                  clickable
                  v-close-popup
                  @click="exportToExcel"
                  :disable="products.length === 0"
                >
                  <q-item-section avatar><q-icon name="download" /></q-item-section>
                  <q-item-section>Exportar Excel</q-item-section>
                </q-item>
                <q-item clickable v-close-popup @click="downloadTemplate">
                  <q-item-section avatar><q-icon name="description" /></q-item-section>
                  <q-item-section>Descargar Plantilla Excel</q-item-section>
                </q-item>
                <q-item
                  clickable
                  v-close-popup
                  @click="openResetSalesDialog"
                  :disable="products.length === 0"
                >
                  <q-item-section avatar><q-icon name="restart_alt" /></q-item-section>
                  <q-item-section>Resetear Ventas</q-item-section>
                </q-item>
                <q-separator />
                <q-item
                  clickable
                  v-close-popup
                  @click="openClearConfirmDialog"
                  :disable="products.length === 0"
                >
                  <q-item-section avatar
                    ><q-icon name="delete_sweep" color="negative"
                  /></q-item-section>
                  <q-item-section>Borrar Todo</q-item-section>
                </q-item>
              </q-list>
            </q-btn-dropdown>

            <input
              type="file"
              ref="fileInput"
              @change="handleFileUpload"
              class="hidden"
              accept=".xlsx, .xls"
            />
          </div>
        </div>
      </q-card-section>
      <q-card-section class="q-pt-none">
        <div class="text-caption text-grey-7">
          Al cargar Excel, asegúrate de que tenga 4 columnas:
          <strong>nombre, cantidad, costo_total, precio_venta</strong> (con o sin fila de
          encabezados).
        </div>
      </q-card-section>
    </q-card>

    <q-table
      :rows="filteredProducts"
      :columns="columns"
      row-key="id"
      :loading="isLoading"
      no-data-label="Aún no has cargado ningún inventario."
      loading-label="Cargando datos..."
      :grid="$q.screen.lt.md"
      card-container-class="justify-center"
      v-model:pagination="pagination"
      flat
      bordered
    >
      <template v-slot:top>
        <div class="full-width row items-center justify-between q-gutter-y-sm">
          <div class="text-h6 text-weight-bold" ref="pageTitleRef">Lista de Productos</div>
          <div class="row q-gutter-xs">
            <span class="kpi-pill kpi-pill--positive tabular-nums">
              <q-icon name="paid" size="15px" />
              <span>Ganancia Total:</span>
              <strong>{{ formatCurrency(summary.standardProfit) }}</strong>
            </span>
            <span class="kpi-pill kpi-pill--primary tabular-nums">
              <q-icon name="shopping_cart" size="15px" />
              <span>Total Venta:</span>
              <strong>{{ formatCurrency(summary.standardSales) }}</strong>
            </span>
            <span class="kpi-pill kpi-pill--accent tabular-nums">
              <q-icon name="star" size="15px" />
              <span>{{ separateAccountingLabel }}:</span>
              <strong>{{ formatCurrency(summary.customProfit) }}</strong>
            </span>
          </div>
        </div>
      </template>

      <template v-slot:item="props">
        <div class="q-pa-xs col-xs-12 col-sm-6 col-md-4">
          <q-card bordered flat :dark="$q.dark.isActive">
            <q-card-section class="row items-center justify-between">
              <div class="col">
                <div class="text-h6" :class="$q.dark.isActive ? 'text-grey-2' : 'text-grey-9'">
                  {{ props.row.nombre }}
                </div>
                <div class="row items-center q-gutter-xs q-mt-xs">
                  <q-badge
                    :color="resolveProductCategory(props.row).color || 'primary'"
                    outline
                    :label="resolveProductCategory(props.row).name"
                  />
                  <q-badge
                    v-if="settings.trackInventoryStock"
                    :color="getStockBadgeColor(props.row.cantidadInventario)"
                    :label="`Stock: ${props.row.cantidadInventario}`"
                  />
                </div>
              </div>
              <div>
                <q-btn
                  dense
                  round
                  flat
                  color="primary"
                  icon="edit"
                  @click="openProductForm(props.row)"
                />
                <q-btn
                  dense
                  round
                  flat
                  color="negative"
                  icon="delete"
                  @click="openDeleteProductDialog(props.row.id)"
                />
              </div>
            </q-card-section>
            <q-separator />
            <q-card-section class="q-gutter-sm">
              <div class="row justify-between">
                <span class="text-caption text-grey">Costo Unitario:</span>
                <span class="text-weight-medium">{{
                  formatCurrency(props.row.costoUnitario)
                }}</span>
              </div>
              <div class="row justify-between">
                <span class="text-caption text-grey">Precio Venta:</span>
                <span class="text-weight-medium">{{
                  formatCurrency(props.row.precioVentaUnitario)
                }}</span>
              </div>
              <div class="row justify-between items-center">
                <span class="text-caption text-grey">Cant. Vendida:</span>
                <div class="row items-center no-wrap">
                  <q-btn
                    dense
                    round
                    flat
                    size="sm"
                    icon="remove"
                    @click="decrementSale(props.row.id)"
                  />
                  <q-input
                    v-if="props.row.id"
                    :model-value="String(props.row.cantidadVendida || 0)"
                    @update:model-value="(val) => updateSales(props.row.id, val)"
                    @keydown="onNumericInput"
                    type="text"
                    inputmode="numeric"
                    dense
                    outlined
                    style="width: 70px"
                    input-class="text-center"
                    class="q-mx-xs"
                  />
                  <q-btn
                    dense
                    round
                    flat
                    size="sm"
                    icon="add"
                    @click="incrementSale(props.row.id)"
                  />
                </div>
              </div>
            </q-card-section>
            <q-card-section class="q-pt-none">
              <div class="row justify-between items-center">
                <q-btn
                  flat
                  dense
                  no-caps
                  color="primary"
                  :icon="props.row.showComment ? 'expand_less' : 'comment'"
                  :label="props.row.comment ? 'Editar Comentario' : 'Añadir Comentario'"
                  @click="props.row.showComment = !props.row.showComment"
                />
              </div>
              <q-slide-transition>
                <div v-show="props.row.showComment">
                  <q-input
                    v-model="props.row.comment"
                    @update:model-value="(val) => updateComment(props.row.id, val)"
                    outlined
                    dense
                    type="textarea"
                    label="Comentario"
                    rows="2"
                    class="q-mt-sm"
                  />
                </div>
              </q-slide-transition>
            </q-card-section>
            <q-card-section
              :class="$q.dark.isActive ? 'bg-grey-9' : 'bg-grey-2'"
              class="text-center"
            >
              <div class="text-subtitle1 text-positive text-weight-bold">
                Ganancia: {{ formatCurrency(calculateProductProfit(props.row)) }}
              </div>
            </q-card-section>
          </q-card>
        </div>
      </template>

      <template v-slot:body-cell-nombre="props">
        <q-td :props="props">
          <div class="row items-center no-wrap q-gutter-x-xs">
            <span>{{ props.row.nombre }}</span>
            <q-badge
              v-if="props.row.isCustom || (props.row.categoryId && props.row.categoryId !== 'general')"
              :color="resolveProductCategory(props.row).color || 'accent'"
              outline
              :label="resolveProductCategory(props.row).name"
            />
          </div>
        </q-td>
      </template>

      <template v-slot:body-cell-cantidadInventario="props">
        <q-td :props="props">
          <q-badge
            :color="getStockBadgeColor(props.row.cantidadInventario)"
            :label="props.row.cantidadInventario"
          />
        </q-td>
      </template>

      <template v-slot:body-cell-cantidadVendida="props">
        <q-td :props="props">
          <div class="row items-center no-wrap justify-center q-gutter-x-sm">
            <q-btn dense round flat size="sm" icon="remove" @click="decrementSale(props.row.id)" />
            <q-input
              v-if="props.row.id"
              :model-value="String(props.row.cantidadVendida || 0)"
              @update:model-value="(val) => updateSales(props.row.id, val)"
              @keydown="onNumericInput"
              type="text"
              inputmode="numeric"
              dense
              outlined
              style="width: 70px; text-align: center"
            />
            <q-btn dense round flat size="sm" icon="add" @click="incrementSale(props.row.id)" />
          </div>
        </q-td>
      </template>
      <template v-slot:body-cell-ganancia="props">
        <q-td :props="props" class="text-weight-bold">
          {{ formatCurrency(calculateProductProfit(props.row)) }}
        </q-td>
      </template>
      <template v-slot:body-cell-comment="props">
        <q-td :props="props">
          <q-input
            :model-value="props.row.comment"
            @update:model-value="(val) => updateComment(props.row.id, val)"
            dense
            borderless
            placeholder="Escribir..."
            input-style="min-width: 150px"
          />
        </q-td>
      </template>
      <template v-slot:body-cell-actions="props">
        <q-td :props="props" class="q-gutter-x-sm">
          <q-btn dense round flat color="primary" icon="edit" @click="openProductForm(props.row)" />
          <q-btn
            dense
            round
            flat
            color="grey-8"
            icon="restart_alt"
            @click="resetSingleSale(props.row.id)"
          />
          <q-btn
            dense
            round
            flat
            color="negative"
            icon="delete"
            @click="openDeleteProductDialog(props.row.id)"
          />
        </q-td>
      </template>
    </q-table>

    <q-page-sticky position="bottom-right" :offset="fabPos">
      <q-fab
        v-model="fabOpen"
        icon="save"
        color="accent"
        direction="up"
        :disable="!hasSales"
        draggable
        @click="handleFabClick"
        v-touch-pan.prevent.mouse="moveFab"
      >
        <q-tooltip>Guardar Venta</q-tooltip>
      </q-fab>
    </q-page-sticky>

    <q-dialog v-model="isFormDialogVisible" @hide="productToEdit = null">
      <ProductForm :product-to-edit="productToEdit" @save="handleProductSave" />
    </q-dialog>
    <q-dialog v-model="isConfirmClearDialogVisible">
      <q-card>
        <q-card-section class="row items-center">
          <q-avatar icon="warning" color="negative" text-color="white" />
          <span class="q-ml-sm">¿Estás seguro de que quieres borrar todos los datos?</span>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat label="Cancelar" color="primary" v-close-popup />
          <q-btn flat label="Borrar Todo" color="negative" @click="confirmClearData" />
        </q-card-actions>
      </q-card>
    </q-dialog>
    <q-dialog v-model="isConfirmDeleteDialogVisible">
      <q-card>
        <q-card-section class="row items-center">
          <q-avatar icon="warning" color="negative" text-color="white" />
          <span class="q-ml-sm">¿Estás seguro de que quieres eliminar este producto?</span>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat label="Cancelar" color="primary" v-close-popup />
          <q-btn flat label="Eliminar" color="negative" @click="confirmDeleteProduct" />
        </q-card-actions>
      </q-card>
    </q-dialog>
    <q-dialog v-model="isConfirmResetDialogVisible">
      <q-card>
        <q-card-section class="row items-center">
          <q-avatar icon="restart_alt" color="primary" text-color="white" />
          <span class="q-ml-sm"
            >¿Estás seguro de que quieres resetear todas las ventas a cero?</span
          >
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat label="Cancelar" v-close-popup />
          <q-btn flat label="Resetear" color="primary" @click="confirmResetAllSales" />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <q-dialog v-model="isConfirmSaveSaleDialogVisible">
      <q-card style="min-width: 350px">
        <q-card-section>
          <div class="text-h6">Confirmar Fecha de Venta</div>
          <p>
            Selecciona la fecha para registrar los productos vendidos. Después, las cantidades se
            resetearán{{ settings.trackInventoryStock ? ' y se descontará el stock disponible' : '' }}.
          </p>
        </q-card-section>
        <q-card-section class="q-pt-none">
          <DatePicker v-model="saleDate" label="Fecha de Venta" />
          <q-input
            v-model="customerName"
            label="Nombre del Cliente (Opcional)"
            outlined
            dense
            class="q-mt-sm"
          />
          <q-input
            v-if="settings.enableReceipts"
            v-model="customerPhone"
            label="WhatsApp del Cliente (Opcional)"
            outlined
            dense
            class="q-mt-sm"
          />
          <q-checkbox
            v-if="settings.enableReceipts"
            v-model="openReceiptOnSave"
            label="Ver / compartir comprobante al guardar (Opcional)"
            dense
            class="q-mt-sm"
          />
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat label="Cancelar" v-close-popup />
          <q-btn flat label="Guardar Venta" color="accent" @click="confirmSaveSale" />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <ReceiptDialog v-model="isReceiptDialogVisible" :sale="lastSavedSale" />
  </q-page>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed, watch } from 'vue';
import { useQuasar, type QTableProps, type QInput } from 'quasar';
import ProductForm from 'src/components/ProductForm.vue';
import DatePicker from 'src/components/DatePicker.vue';
import ReceiptDialog from 'src/components/ReceiptDialog.vue';
import { showSuccessNotification, showErrorNotification } from 'src/utils/notifications';
import { db } from 'src/utils/db';
import type { Product, Sale } from 'src/types/models';
import { exportToExcel as exportUtil } from 'src/utils/excelExporter';
import { parseProductsFromExcel } from 'src/utils/excelImporter';
import { downloadProductTemplateExcel } from 'src/utils/backupService';
import { recordSale } from 'src/utils/salesService';
import {
  calculateProductProfit,
  createKeyedDebouncer,
  summarizeProducts,
} from 'src/utils/calculations';
import { formatCurrency } from 'src/utils/formatters';
import { useSettings } from 'src/composables/useSettings';

const $q = useQuasar();
const { settings, separateAccountingLabel, resolveProductCategory } = useSettings();

interface ProductWithUI extends Product {
  showComment?: boolean;
}

// --- STATE ---
const products = ref<ProductWithUI[]>([]);
const isLoading = ref<boolean>(true);
const searchTerm = ref<string>('');
const categoryFilter = ref<string>('all');
const pagination = ref({
  sortBy: 'desc',
  descending: false,
  page: 1,
  rowsPerPage: 10,
});
const pageTitleRef = ref<HTMLElement | null>(null);

const fileInput = ref<HTMLInputElement | null>(null);
const isFormDialogVisible = ref(false);
const productToEdit = ref<Product | null>(null);
const isConfirmClearDialogVisible = ref(false);
const isConfirmDeleteDialogVisible = ref(false);
const isConfirmResetDialogVisible = ref(false);
const isConfirmSaveSaleDialogVisible = ref(false);
const productToDeleteId = ref<number | null>(null);
const saleDate = ref<number>(Date.now());
const customerName = ref<string>('');
const customerPhone = ref<string>('');
const openReceiptOnSave = ref<boolean>(false);
const isReceiptDialogVisible = ref<boolean>(false);
const lastSavedSale = ref<Sale | null>(null);
const fabOpen = ref(false);
const fabPos = ref<[number, number]>([18, 18]);
const searchInputRef = ref<QInput | null>(null);

const categoryFilterOptions = computed(() => [
  { label: 'Todas las categorías', value: 'all' },
  ...settings.value.categories.map((c) => ({ label: c.name, value: c.id })),
]);

const filteredProducts = computed(() => {
  const term = searchTerm.value.trim().toLowerCase();
  return products.value.filter((p) => {
    const matchesSearch = !term || p.nombre.toLowerCase().includes(term);
    if (!matchesSearch) return false;
    if (categoryFilter.value === 'all') return true;
    const cat = resolveProductCategory(p);
    return cat.id === categoryFilter.value;
  });
});

function getStockBadgeColor(stock: number): string {
  if (stock <= 0) return 'negative';
  if (stock <= settings.value.lowStockThreshold) return 'warning';
  return 'positive';
}

// --- UTILITY FUNCTIONS ---
function onNumericInput(evt: KeyboardEvent) {
  if (
    !/^[0-9]$/.test(evt.key) &&
    !['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(evt.key)
  ) {
    evt.preventDefault();
  }
}

watch(
  () => pagination.value.page,
  () => {
    if (pageTitleRef.value) {
      pageTitleRef.value.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  },
);

// --- DATABASE & CORE LOGIC ---
async function loadProductsFromDB(): Promise<void> {
  try {
    const allProducts = await db.products.toArray();
    products.value = allProducts.map((p) => ({
      ...p,
      cantidadVendida: p.cantidadVendida || 0,
      comment: p.comment || '',
      isCustom: p.isCustom || false,
    }));
  } catch {
    showErrorNotification('Error al cargar productos.');
  } finally {
    isLoading.value = false;
  }
}

onMounted(() => {
  void loadProductsFromDB();
});

const salesDebouncer = createKeyedDebouncer<number, [number]>(
  async (productId, numericValue) => {
    try {
      await db.products.update(productId, {
        cantidadVendida: numericValue,
        updatedAt: Date.now(),
      });
    } catch {
      showErrorNotification('No se pudo guardar la venta.');
    }
  },
  350,
);

const commentDebouncer = createKeyedDebouncer<number, [string]>(
  async (productId, comment) => {
    try {
      await db.products.update(productId, { comment, updatedAt: Date.now() });
    } catch {
      showErrorNotification('No se pudo guardar el comentario.');
    }
  },
  350,
);

onUnmounted(() => {
  salesDebouncer.cancelAll();
  commentDebouncer.cancelAll();
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const moveFab = (ev: any) => {
  if (ev.isFinal) {
    return;
  }
  fabPos.value = [fabPos.value[0] - ev.delta.x, fabPos.value[1] - ev.delta.y];
};

function updateSales(productId: number | undefined, value: string | number | null) {
  if (typeof productId === 'undefined') return;
  const stringValue = String(value ?? '');
  const numericValue = parseInt(stringValue.replace(/\D/g, ''), 10) || 0;
  const product = products.value.find((p) => p.id === productId);
  if (product) {
    product.cantidadVendida = numericValue;
    salesDebouncer.schedule(productId, numericValue);
  }
}

function updateComment(productId: number | undefined, value: string | number | null) {
  if (typeof productId === 'undefined') return;
  const comment = String(value ?? '');
  const product = products.value.find((p) => p.id === productId);
  if (product) {
    product.comment = comment;
    commentDebouncer.schedule(productId, comment);
  }
}

function incrementSale(productId: number | undefined) {
  if (typeof productId === 'undefined') return;
  const product = products.value.find((p) => p.id === productId);
  if (product) {
    const newValue = (product.cantidadVendida || 0) + 1;
    updateSales(productId, newValue);
  }
}

function decrementSale(productId: number | undefined) {
  if (typeof productId === 'undefined') return;
  const product = products.value.find((p) => p.id === productId);
  if (product && product.cantidadVendida && product.cantidadVendida > 0) {
    const newValue = product.cantidadVendida - 1;
    updateSales(productId, newValue);
  }
}

async function resetSingleSale(productId: number | undefined) {
  if (typeof productId === 'undefined') return;
  salesDebouncer.cancel(productId);
  commentDebouncer.cancel(productId);
  const product = products.value.find((p) => p.id === productId);
  if (product) {
    product.cantidadVendida = 0;
    product.comment = '';
  }
  try {
    await db.products.update(productId, { cantidadVendida: 0, comment: '', updatedAt: Date.now() });
  } catch {
    showErrorNotification('Error al resetear el producto.');
  }
}

// --- FILE & FORM HANDLING ---
function triggerFileInput() {
  fileInput.value?.click();
}

async function downloadTemplate() {
  await downloadProductTemplateExcel();
}

function openProductForm(product: Product | null = null) {
  productToEdit.value = product;
  isFormDialogVisible.value = true;
}

async function handleProductSave(productData: Product) {
  try {
    const now = Date.now();
    if (productData.id) {
      await db.products.update(productData.id, { ...productData, updatedAt: now });
      showSuccessNotification('Producto actualizado con éxito.');
    } else {
      await db.products.add({ ...productData, cantidadVendida: 0, comment: '', updatedAt: now });
      showSuccessNotification('Producto guardado con éxito.');
    }
    await loadProductsFromDB();
    isFormDialogVisible.value = false;
  } catch {
    showErrorNotification('Error al guardar el producto.');
  }
}

async function handleFileUpload(event: Event) {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  if (!file) return;
  isLoading.value = true;
  try {
    const productsToSave = await parseProductsFromExcel(file);
    await db.products.bulkAdd(productsToSave);
    await loadProductsFromDB();
    showSuccessNotification(`Éxito: ${productsToSave.length} productos cargados.`);
  } catch (error) {
    showErrorNotification(`Error: ${error instanceof Error ? error.message : 'Desconocido'}`);
  } finally {
    isLoading.value = false;
    if (target) target.value = '';
  }
}

// --- DIALOG CONFIRMATIONS ---
function openClearConfirmDialog() {
  isConfirmClearDialogVisible.value = true;
}
async function confirmClearData() {
  try {
    salesDebouncer.cancelAll();
    commentDebouncer.cancelAll();
    await db.products.clear();
    await loadProductsFromDB();
    showSuccessNotification('Todos los datos han sido borrados.');
  } catch {
    showErrorNotification('Error al borrar los datos.');
  } finally {
    isConfirmClearDialogVisible.value = false;
  }
}

function openDeleteProductDialog(id: number | undefined) {
  if (typeof id === 'number') {
    productToDeleteId.value = id;
    isConfirmDeleteDialogVisible.value = true;
  }
}
async function confirmDeleteProduct() {
  if (productToDeleteId.value === null) return;
  try {
    salesDebouncer.cancel(productToDeleteId.value);
    commentDebouncer.cancel(productToDeleteId.value);
    await db.products.delete(productToDeleteId.value);
    await loadProductsFromDB();
    showSuccessNotification('Producto eliminado con éxito.');
  } catch {
    showErrorNotification('Error al eliminar el producto.');
  } finally {
    isConfirmDeleteDialogVisible.value = false;
    productToDeleteId.value = null;
  }
}

function openResetSalesDialog() {
  isConfirmResetDialogVisible.value = true;
}
async function confirmResetAllSales() {
  try {
    salesDebouncer.cancelAll();
    commentDebouncer.cancelAll();
    const now = Date.now();
    const updatedProducts = products.value.map((p) => {
      const clean: Product = {
        ...(p.id !== undefined ? { id: p.id } : {}),
        nombre: p.nombre,
        cantidadInventario: p.cantidadInventario,
        costoUnitario: p.costoUnitario,
        precioVentaUnitario: p.precioVentaUnitario,
        cantidadVendida: 0,
        comment: '',
        isCustom: !!p.isCustom,
        ...(p.categoryId ? { categoryId: p.categoryId } : {}),
        updatedAt: now,
      };
      return clean;
    });
    await db.products.bulkPut(updatedProducts);
    await loadProductsFromDB();
    showSuccessNotification('Todas las ventas han sido reseteadas.');
  } catch {
    showErrorNotification('Error al resetear las ventas.');
  } finally {
    isConfirmResetDialogVisible.value = false;
  }
}

function handleFabClick() {
  if (hasSales.value) {
    openSaveSaleDialog();
  }
}

function openSaveSaleDialog() {
  saleDate.value = Date.now();
  customerName.value = '';
  customerPhone.value = '';
  isConfirmSaveSaleDialogVisible.value = true;
}

async function confirmSaveSale() {
  try {
    salesDebouncer.cancelAll();
    commentDebouncer.cancelAll();
    const result = await recordSale({
      products: products.value,
      saleDate: saleDate.value,
      customerName: customerName.value,
      customerPhone: customerPhone.value,
    });
    await loadProductsFromDB();
    showSuccessNotification('Venta guardada con éxito.');
    if (settings.value.enableReceipts && openReceiptOnSave.value) {
      lastSavedSale.value = result.sale;
      isReceiptDialogVisible.value = true;
    }
  } catch (error) {
    showErrorNotification(error instanceof Error ? error.message : 'Error al guardar la venta.');
  } finally {
    isConfirmSaveSaleDialogVisible.value = false;
  }
}

function handleSearchClear() {
  searchTerm.value = '';
  if (searchInputRef.value) {
    setTimeout(() => {
      searchInputRef.value?.$el.querySelector('input')?.focus();
    }, 50);
  }
}

// --- EXPORT & COMPUTEDS ---
const hasSales = computed(() =>
  products.value.some((p) => p.cantidadVendida && p.cantidadVendida > 0),
);

const summary = computed(() => summarizeProducts(products.value));

async function exportToExcel() {
  if (products.value.length === 0) {
    showErrorNotification('No hay productos para exportar.');
    return;
  }

  const dataToExport = products.value.map((p) => ({
    nombre: p.nombre,
    categoria: resolveProductCategory(p).name,
    cantidad: p.cantidadInventario,
    costo_total: p.costoUnitario * p.cantidadInventario,
    precio_venta: p.precioVentaUnitario,
    cantidad_vendida: p.cantidadVendida || 0,
    ganancia_calculada: calculateProductProfit(p),
  }));
  await exportUtil({ data: dataToExport, fileName: 'ReporteGanancias' });
}

const columns = computed<QTableProps['columns']>(() => {
  const cols: NonNullable<QTableProps['columns']> = [
    { name: 'nombre', label: 'Producto', field: 'nombre', align: 'left', sortable: true },
  ];

  if (settings.value.trackInventoryStock) {
    cols.push({
      name: 'cantidadInventario',
      label: 'Stock',
      field: 'cantidadInventario',
      align: 'center',
      sortable: true,
    });
  }

  cols.push(
    {
      name: 'costoUnitario',
      label: 'Costo Unit.',
      field: 'costoUnitario',
      format: (val: number) => formatCurrency(val),
      sortable: true,
    },
    {
      name: 'precioVentaUnitario',
      label: 'Precio Venta Unit.',
      field: 'precioVentaUnitario',
      format: (val: number) => formatCurrency(val),
      sortable: true,
    },
    {
      name: 'cantidadVendida',
      label: 'Cantidad Vendida',
      field: 'cantidadVendida',
      align: 'center',
    },
    { name: 'comment', label: 'Comentario', field: 'comment', align: 'left' },
    {
      name: 'ganancia',
      label: 'Ganancia',
      field: (row: ProductWithUI) => calculateProductProfit(row),
      align: 'right',
      sortable: true,
    },
    { name: 'actions', label: 'Acciones', field: 'actions', align: 'right' },
  );

  return cols;
});

watch(
  () => isConfirmSaveSaleDialogVisible.value,
  (value) => {
    if (!value) {
      fabOpen.value = false;
    }
  },
);
</script>

<style>
.hidden {
  display: none;
}
</style>
