<template>
  <q-page class="q-pa-md">
    <q-card flat>
      <q-card-section class="row items-center justify-between">
        <div class="text-h6" ref="pageTitleRef">Historial de Ventas (Facturas)</div>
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
            <q-tooltip>Exportar ventas visibles</q-tooltip>
          </q-btn>
        </div>
      </q-card-section>

      <q-card-section class="row q-gutter-md items-center">
        <q-input
          v-model="searchTerm"
          label="Buscar por cliente..."
          dense
          filled
          class="col-12 col-sm-3"
          clearable
          debounce="300"
        >
          <template v-slot:prepend><q-icon name="search" /></template>
        </q-input>
        <q-select
          v-if="settings.enablePaymentTracking || salesSummary.pendingInvoiceCount > 0"
          v-model="paymentFilter"
          :options="[
            { label: 'Todas', value: 'all' },
            { label: 'Pagadas', value: 'paid' },
            { label: 'Por Cobrar (Fiados)', value: 'pending' },
          ]"
          label="Estado de Pago"
          dense
          filled
          emit-value
          map-options
          class="col-12 col-sm-auto"
          style="min-width: 170px"
        />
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
          <div class="full-width row justify-between items-center q-mb-md q-gutter-y-xs">
            <div class="text-subtitle2 text-grey-7">Resumen de lo filtrado:</div>
            <div class="row q-gutter-xs">
              <span class="kpi-pill kpi-pill--primary tabular-nums">
                <q-icon name="receipt" size="15px" />
                <span>Facturas:</span>
                <strong>{{ salesSummary.invoiceCount }}</strong>
              </span>
              <span class="kpi-pill kpi-pill--positive tabular-nums">
                <q-icon name="attach_money" size="15px" />
                <span>Venta Total:</span>
                <strong>{{ formatCurrency(salesSummary.standardSales) }}</strong>
                <q-tooltip>Ventas de productos estándar (coincide con Transacciones)</q-tooltip>
              </span>
              <span class="kpi-pill kpi-pill--info tabular-nums">
                <q-icon name="trending_up" size="15px" />
                <span>Ganancia:</span>
                <strong>{{ formatCurrency(salesSummary.standardProfit) }}</strong>
                <q-tooltip>Ganancia de productos estándar (coincide con Transacciones)</q-tooltip>
              </span>
              <span
                v-if="salesSummary.customProfit > 0 || salesSummary.customSales > 0"
                class="kpi-pill kpi-pill--accent tabular-nums"
              >
                <q-icon name="star" size="15px" />
                <span>Personalizados:</span>
                <strong>{{ formatCurrency(salesSummary.customProfit) }}</strong>
              </span>
              <span
                v-if="salesSummary.totalPendingReceivable > 0"
                class="kpi-pill kpi-pill--warning tabular-nums"
              >
                <q-icon name="pending_actions" size="15px" />
                <span>Por Cobrar:</span>
                <strong>{{ formatCurrency(salesSummary.totalPendingReceivable) }}</strong>
                <q-tooltip>
                  {{ salesSummary.pendingInvoiceCount }} facturas con saldo pendiente
                </q-tooltip>
              </span>
            </div>
          </div>
        </template>

        <template v-slot:item="props">
          <div class="q-pa-xs col-xs-12 col-sm-6 col-md-4">
            <q-card bordered flat :dark="$q.dark.isActive">
              <q-card-section class="row items-center justify-between">
                <div class="text-subtitle1 text-weight-bold">
                  {{ formatDateTime(props.row.date) }}
                </div>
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
                <div
                  v-if="settings.enablePaymentTracking || getRemaining(props.row) > 0"
                  class="row items-center justify-between q-pt-xs"
                >
                  <q-badge
                    v-if="props.row.paymentMethod"
                    color="grey-7"
                    outline
                    :label="props.row.paymentMethod"
                  />
                  <q-badge
                    :color="getRemaining(props.row) > 0 ? 'warning' : 'positive'"
                    :text-color="getRemaining(props.row) > 0 ? 'black' : 'white'"
                    :label="
                      getRemaining(props.row) > 0
                        ? `Debe: ${formatCurrency(getRemaining(props.row))}`
                        : 'Pagada'
                    "
                  />
                </div>
              </q-card-section>
              <q-card-actions align="right">
                <q-btn
                  v-if="getRemaining(props.row) > 0"
                  flat
                  round
                  color="warning"
                  icon="payments"
                  @click="openPaymentDialog(props.row)"
                >
                  <q-tooltip>Registrar Abono / Cobrar</q-tooltip>
                </q-btn>
                <q-btn
                  v-if="settings.enableReceipts"
                  flat
                  round
                  color="positive"
                  icon="receipt_long"
                  @click="openReceipt(props.row)"
                >
                  <q-tooltip>Comprobante para cliente (Opcional)</q-tooltip>
                </q-btn>
                <q-btn
                  flat
                  round
                  color="secondary"
                  icon="edit"
                  @click="openEditSaleDialog(props.row)"
                >
                  <q-tooltip>Editar Factura (Fecha, Cliente, Ítems)</q-tooltip>
                </q-btn>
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

        <template v-slot:body-cell-paymentStatus="props">
          <q-td :props="props">
            <div class="row items-center justify-center q-gutter-xs">
              <q-badge
                v-if="props.row.paymentMethod"
                color="grey-7"
                outline
                :label="props.row.paymentMethod"
              />
              <q-badge
                :color="getRemaining(props.row) > 0 ? 'warning' : 'positive'"
                :text-color="getRemaining(props.row) > 0 ? 'black' : 'white'"
                :label="
                  getRemaining(props.row) > 0
                    ? `Debe ${formatCurrency(getRemaining(props.row))}`
                    : 'Pagada'
                "
              />
            </div>
          </q-td>
        </template>

        <template v-slot:body-cell-actions="props">
          <q-td :props="props">
            <q-btn
              v-if="getRemaining(props.row) > 0"
              dense
              round
              flat
              color="warning"
              icon="payments"
              @click="openPaymentDialog(props.row)"
            >
              <q-tooltip>Registrar Abono / Cobrar</q-tooltip>
            </q-btn>
            <q-btn
              v-if="settings.enableReceipts"
              dense
              round
              flat
              color="positive"
              icon="receipt_long"
              @click="openReceipt(props.row)"
            >
              <q-tooltip>Comprobante para cliente (Opcional)</q-tooltip>
            </q-btn>
            <q-btn
              dense
              round
              flat
              color="secondary"
              icon="edit"
              @click="openEditSaleDialog(props.row)"
            >
              <q-tooltip>Editar Factura (Fecha, Cliente, Ítems)</q-tooltip>
            </q-btn>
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
              <div class="text-subtitle1">{{ formatDateTime(selectedSale.date) }}</div>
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
              <tr
                v-for="(item, index) in selectedSale.items"
                :key="item.itemId || `${item.productId}-${index}`"
              >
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

          <div class="row justify-between items-center q-mt-md">
            <div class="row q-gutter-xs">
              <q-btn
                outline
                dense
                no-caps
                color="secondary"
                icon="edit"
                label="Editar Factura"
                @click="openEditFromDetails"
              />
              <q-btn
                v-if="settings.enableReceipts"
                outline
                dense
                no-caps
                color="positive"
                icon="receipt_long"
                label="Comprobante Cliente"
                @click="openReceipt(selectedSale)"
              />
            </div>
            <div class="text-h6">Total: {{ formatCurrency(selectedSale.total) }}</div>
          </div>
        </q-card-section>
      </q-card>
    </q-dialog>

    <!-- Diálogo para Editar Factura (Fecha, Cliente e Ítems con sincronización a transacciones) -->
    <q-dialog v-model="isEditDialogVisible" :maximized="$q.screen.lt.sm">
      <q-card
        class="column no-wrap"
        :style="$q.screen.lt.sm ? 'width: 100%; height: 100%;' : 'width: 660px; max-width: 95vw; max-height: 90vh;'"
      >
        <q-card-section class="bg-secondary text-white row items-start justify-between no-wrap q-py-sm q-px-md">
          <div class="col q-pr-sm">
            <div class="text-h6">Editar Factura</div>
            <div class="text-caption">
              Al guardar, las transacciones unitarias asociadas se actualizarán automáticamente.
            </div>
          </div>
          <q-btn icon="close" flat round dense v-close-popup class="q-mt-xs" />
        </q-card-section>

        <q-form @submit.prevent="confirmEditSale" class="col column no-wrap" style="min-height: 0">
          <q-card-section class="col scroll q-pa-md">
            <div class="row q-col-gutter-sm">
              <div class="col-12 col-sm-7">
                <DatePicker v-model="editForm.date" label="Fecha de la Factura" dense />
              </div>
              <div class="col-12 col-sm-5">
                <q-input
                  v-model="editForm.time"
                  label="Hora (HH:mm)"
                  type="time"
                  filled
                  dense
                />
              </div>

              <div class="col-12">
                <q-input
                  v-model="editForm.customerName"
                  label="Nombre del Cliente"
                  outlined
                  dense
                />
              </div>

              <div
                v-if="settings.enableReceipts"
                :class="settings.enablePaymentTracking ? 'col-12 col-sm-6' : 'col-12'"
              >
                <q-input
                  v-model="editForm.customerPhone"
                  label="WhatsApp del Cliente (Opcional)"
                  outlined
                  dense
                  clearable
                />
              </div>

              <div
                v-if="settings.enablePaymentTracking"
                :class="settings.enableReceipts ? 'col-12 col-sm-6' : 'col-12'"
              >
                <q-select
                  v-model="editForm.paymentMethod"
                  :options="settings.paymentMethods"
                  label="Método de Pago"
                  outlined
                  dense
                  clearable
                />
              </div>
            </div>

            <q-separator class="q-my-md" />

            <div class="text-subtitle2 q-mb-sm">Productos de la Factura</div>

            <!-- Vista PC / Tablet: tabla limpia -->
            <q-markup-table v-if="$q.screen.gt.xs" flat dense bordered>
              <thead>
                <tr>
                  <th class="text-left">Producto</th>
                  <th class="text-center" style="width: 96px">Cant.</th>
                  <th class="text-right" style="width: 145px">Precio Unit.</th>
                  <th class="text-right">Subtotal</th>
                  <th class="text-center" style="width: 44px"></th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(item, idx) in editForm.items"
                  :key="item.itemId || `${item.productId}-${idx}`"
                >
                  <td>
                    {{ item.nombre }}
                    <span v-if="item.isCustom" class="text-caption text-accent">(Custom)</span>
                  </td>
                  <td class="text-center">
                    <q-input
                      v-model.number="item.quantity"
                      type="number"
                      min="1"
                      dense
                      outlined
                      input-class="text-center"
                    />
                  </td>
                  <td class="text-right">
                    <NumericInput v-model="item.unitPrice" format="currency" />
                  </td>
                  <td class="text-right text-weight-medium tabular-nums">
                    {{ formatCurrency((item.unitPrice || 0) * Math.max(1, item.quantity || 1)) }}
                  </td>
                  <td class="text-center">
                    <q-btn
                      flat
                      round
                      dense
                      size="sm"
                      color="negative"
                      icon="close"
                      :disable="editForm.items.length <= 1"
                      @click="removeEditItem(idx)"
                    >
                      <q-tooltip>Quitar producto</q-tooltip>
                    </q-btn>
                  </td>
                </tr>
              </tbody>
            </q-markup-table>

            <!-- Vista Móvil: tarjetas apiladas sin desbordamiento horizontal -->
            <div v-else class="q-gutter-y-sm">
              <q-card
                v-for="(item, idx) in editForm.items"
                :key="item.itemId || `${item.productId}-${idx}`"
                flat
                bordered
              >
                <q-card-section class="q-pa-sm">
                  <div class="row items-center justify-between no-wrap q-mb-xs">
                    <div class="text-subtitle2 text-weight-bold ellipsis col">
                      {{ item.nombre }}
                      <span v-if="item.isCustom" class="text-caption text-accent">(Custom)</span>
                    </div>
                    <q-btn
                      flat
                      round
                      dense
                      size="sm"
                      color="negative"
                      icon="close"
                      :disable="editForm.items.length <= 1"
                      @click="removeEditItem(idx)"
                    />
                  </div>

                  <div class="row q-col-gutter-sm items-center">
                    <div class="col-5">
                      <q-input
                        v-model.number="item.quantity"
                        label="Cant."
                        type="number"
                        min="1"
                        dense
                        outlined
                        input-class="text-center"
                      />
                    </div>
                    <div class="col-7">
                      <NumericInput
                        v-model="item.unitPrice"
                        label="Precio Unit."
                        format="currency"
                      />
                    </div>
                  </div>

                  <div class="row justify-between items-center q-mt-xs text-caption">
                    <span class="text-grey">Subtotal:</span>
                    <strong class="text-body2 tabular-nums">
                      {{ formatCurrency((item.unitPrice || 0) * Math.max(1, item.quantity || 1)) }}
                    </strong>
                  </div>
                </q-card-section>
              </q-card>
            </div>

            <div
              class="row justify-between items-center q-pa-sm rounded-borders q-mt-md"
              :class="$q.dark.isActive ? 'bg-grey-9' : 'bg-grey-2'"
            >
              <div class="text-caption text-positive">
                Nueva Ganancia: <strong class="tabular-nums">{{ formatCurrency(editPreview.totalProfit) }}</strong>
              </div>
              <div class="text-subtitle1 text-weight-bold tabular-nums">
                Nuevo Total: {{ formatCurrency(editPreview.total) }}
              </div>
            </div>
          </q-card-section>

          <q-separator />

          <q-card-actions align="right" class="q-px-md q-py-sm">
            <q-btn flat label="Cancelar" v-close-popup />
            <q-btn
              type="submit"
              color="secondary"
              icon="save"
              label="Guardar Cambios"
              :loading="isSavingEdit"
            />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>

    <!-- Diálogo para Registrar Abono / Cobro de Fiado -->
    <q-dialog v-model="isPaymentDialogVisible">
      <q-card v-if="saleForPayment" style="width: 380px; max-width: 92vw">
        <q-card-section class="bg-warning text-black">
          <div class="text-h6">Registrar Abono / Pago</div>
          <div class="text-caption">
            Cliente: <strong>{{ saleForPayment.customerName }}</strong>
          </div>
        </q-card-section>
        <q-card-section class="q-gutter-sm">
          <div class="row justify-between text-body2">
            <span>Total de la Factura:</span>
            <strong>{{ formatCurrency(saleForPayment.total) }}</strong>
          </div>
          <div class="row justify-between text-body2 text-positive">
            <span>Pagado hasta ahora:</span>
            <strong>{{ formatCurrency(saleForPayment.amountPaid || 0) }}</strong>
          </div>
          <div class="row justify-between text-subtitle1 text-negative">
            <span>Saldo Pendiente:</span>
            <strong>{{ formatCurrency(getRemaining(saleForPayment)) }}</strong>
          </div>

          <NumericInput
            v-model="paymentAmountInput"
            label="Monto del Abono"
            format="currency"
            class="q-mt-sm"
          />
        </q-card-section>
        <q-card-actions align="between" class="q-px-md q-pb-md">
          <q-btn
            flat
            no-caps
            color="positive"
            label="Liquidar Total"
            @click="paymentAmountInput = getRemaining(saleForPayment)"
          />
          <div>
            <q-btn flat label="Cancelar" v-close-popup />
            <q-btn
              color="primary"
              label="Guardar Abono"
              @click="confirmRegisterPayment"
            />
          </div>
        </q-card-actions>
      </q-card>
    </q-dialog>

    <ReceiptDialog v-model="isReceiptVisible" :sale="receiptSale" />

    <!-- Confirmar Borrado -->
    <q-dialog v-model="isDeleteConfirmVisible">
      <q-card>
        <q-card-section class="row items-center">
          <q-avatar icon="warning" color="negative" text-color="white" />
          <span class="q-ml-sm"
            >¿Eliminar esta factura y únicamente las transacciones de venta asociadas a ella? Los
            gastos y otras ventas del mismo día permanecerán intactos.</span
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
import { type QTableProps, useQuasar } from 'quasar';
import { db } from 'src/utils/db';
import type { Sale, SaleItem } from 'src/types/models';
import DatePicker from 'src/components/DatePicker.vue';
import NumericInput from 'src/components/NumericInput.vue';
import ReceiptDialog from 'src/components/ReceiptDialog.vue';
import { useSettings } from 'src/composables/useSettings';
import { showSuccessNotification, showErrorNotification } from 'src/utils/notifications';
import { exportToExcel } from 'src/utils/excelExporter';
import { parseSalesFromExcel } from 'src/utils/excelImporter';
import {
  deleteSaleCascade,
  importSalesAtomic,
  registerSalePayment,
  updateSaleCascade,
} from 'src/utils/salesService';
import {
  combineDateAndTime,
  getSaleRemainingBalance,
  isWithinDateRange,
  recalculateSaleItems,
  summarizeSales,
} from 'src/utils/calculations';
import { formatCurrency, formatDate } from 'src/utils/formatters';

const $q = useQuasar();
const { settings } = useSettings();
const isLoading = ref(true);
const isReceiptVisible = ref(false);
const receiptSale = ref<Sale | null>(null);

const isPaymentDialogVisible = ref(false);
const saleForPayment = ref<Sale | null>(null);
const paymentAmountInput = ref(0);
const paymentFilter = ref<'all' | 'paid' | 'pending'>('all');

const isEditDialogVisible = ref(false);
const isSavingEdit = ref(false);
const editingSaleId = ref<number | null>(null);
const editingOriginalDate = ref<number>(Date.now());
const editForm = ref<{
  date: number | null;
  time: string;
  customerName: string;
  customerPhone: string;
  paymentMethod: string;
  items: SaleItem[];
}>({
  date: Date.now(),
  time: '00:00',
  customerName: '',
  customerPhone: '',
  paymentMethod: '',
  items: [],
});

const editPreview = computed(() => recalculateSaleItems(editForm.value.items));

function openEditSaleDialog(sale: Sale) {
  if (typeof sale.id !== 'number') return;
  editingSaleId.value = sale.id;
  editingOriginalDate.value = sale.date;
  editForm.value = {
    date: sale.date,
    time: formatDate(sale.date, 'HH:mm'),
    customerName: sale.customerName,
    customerPhone: sale.customerPhone || '',
    paymentMethod: sale.paymentMethod || '',
    items: sale.items.map((item) => ({ ...item })),
  };
  isEditDialogVisible.value = true;
}

function openEditFromDetails() {
  if (!selectedSale.value) return;
  const saleToEdit = selectedSale.value;
  isDetailsVisible.value = false;
  openEditSaleDialog(saleToEdit);
}

function removeEditItem(index: number) {
  if (editForm.value.items.length <= 1) return;
  editForm.value.items.splice(index, 1);
}

async function confirmEditSale() {
  if (editingSaleId.value === null) return;
  if (!editForm.value.date) {
    showErrorNotification('Debes seleccionar una fecha válida.');
    return;
  }

  isSavingEdit.value = true;
  try {
    const finalTimestamp = combineDateAndTime(
      editForm.value.date,
      editForm.value.time,
      editingOriginalDate.value,
    );

    const { updatedTransactionsCount } = await updateSaleCascade(editingSaleId.value, {
      date: finalTimestamp,
      customerName: editForm.value.customerName,
      customerPhone: editForm.value.customerPhone,
      paymentMethod: editForm.value.paymentMethod,
      items: editForm.value.items,
    });

    showSuccessNotification(
      `Factura actualizada (${updatedTransactionsCount} transacciones sincronizadas).`,
    );
    isEditDialogVisible.value = false;
    editingSaleId.value = null;
    await loadSales();
  } catch (err) {
    showErrorNotification(err instanceof Error ? err.message : 'Error al actualizar la factura.');
  } finally {
    isSavingEdit.value = false;
  }
}

function openReceipt(sale: Sale) {
  receiptSale.value = sale;
  isReceiptVisible.value = true;
}

function getRemaining(sale: Sale): number {
  return getSaleRemainingBalance(sale);
}

function openPaymentDialog(sale: Sale) {
  saleForPayment.value = sale;
  paymentAmountInput.value = getSaleRemainingBalance(sale);
  isPaymentDialogVisible.value = true;
}

async function confirmRegisterPayment() {
  if (!saleForPayment.value?.id) return;
  try {
    await registerSalePayment(saleForPayment.value.id, paymentAmountInput.value);
    showSuccessNotification('Abono registrado con éxito.');
    isPaymentDialogVisible.value = false;
    saleForPayment.value = null;
    await loadSales();
  } catch (err) {
    showErrorNotification(err instanceof Error ? err.message : 'Error al registrar abono.');
  }
}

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
  try {
    allSales.value = await db.sales.orderBy('date').reverse().toArray();
  } catch {
    showErrorNotification('Error al cargar el historial de ventas.');
  } finally {
    isLoading.value = false;
  }
}

onMounted(() => {
  void loadSales();
});

const filteredSales = computed(() => {
  const term = searchTerm.value.trim().toLowerCase();
  return allSales.value.filter((sale) => {
    const inRange = isWithinDateRange(sale.date, dateRange.value.from, dateRange.value.to);
    const matchesSearch = !term || sale.customerName.toLowerCase().includes(term);
    if (!inRange || !matchesSearch) return false;

    if (paymentFilter.value === 'paid') {
      return getSaleRemainingBalance(sale) === 0;
    }
    if (paymentFilter.value === 'pending') {
      return getSaleRemainingBalance(sale) > 0;
    }
    return true;
  });
});

const salesSummary = computed(() => summarizeSales(filteredSales.value));

function clearFilters() {
  dateRange.value = { from: null, to: null };
  searchTerm.value = '';
  paymentFilter.value = 'all';
}

function openSaleDetails(sale: Sale) {
  selectedSale.value = sale;
  isDetailsVisible.value = true;
}

function openDeleteDialog(id: number | undefined) {
  if (typeof id === 'number') {
    saleToDeleteId.value = id;
    isDeleteConfirmVisible.value = true;
  }
}

async function confirmDelete() {
  if (saleToDeleteId.value === null) return;
  try {
    await deleteSaleCascade(saleToDeleteId.value);
    showSuccessNotification('Venta y sus transacciones asociadas eliminadas.');
    await loadSales();
  } catch {
    showErrorNotification('Error al eliminar venta.');
  } finally {
    isDeleteConfirmVisible.value = false;
    saleToDeleteId.value = null;
  }
}

// --- IMPORT / EXPORT ---
const fileInput = ref<HTMLInputElement | null>(null);

function triggerFileInput() {
  fileInput.value?.click();
}

function formatDateTime(ts: number) {
  return formatDate(ts, 'DD/MM/YYYY HH:mm');
}

async function exportSales() {
  if (filteredSales.value.length === 0) {
    showErrorNotification('No hay ventas para exportar.');
    return;
  }

  const flatData: Record<string, unknown>[] = [];

  filteredSales.value.forEach((sale) => {
    sale.items.forEach((item) => {
      flatData.push({
        Fecha: formatDateTime(sale.date),
        Cliente: sale.customerName,
        'Método Pago': sale.paymentMethod || 'Efectivo',
        'Saldo Pendiente': getSaleRemainingBalance(sale),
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

async function handleFileUpload(event: Event) {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  if (!file) return;

  isLoading.value = true;
  try {
    const { sales } = await parseSalesFromExcel(file);
    const { salesCount, transactionsCount } = await importSalesAtomic(sales);
    showSuccessNotification(
      `Importadas ${salesCount} ventas y ${transactionsCount} transacciones.`,
    );
    await loadSales();
  } catch (err) {
    console.error(err);
    showErrorNotification(
      err instanceof Error ? err.message : 'Error al importar ventas desde Excel.',
    );
  } finally {
    isLoading.value = false;
    if (target) target.value = '';
  }
}

const columns = computed<QTableProps['columns']>(() => {
  const cols: NonNullable<QTableProps['columns']> = [
    {
      name: 'date',
      label: 'Fecha',
      field: 'date',
      format: formatDateTime,
      sortable: true,
      align: 'left',
    },
    { name: 'customer', label: 'Cliente', field: 'customerName', sortable: true, align: 'left' },
  ];

  if (settings.value.enablePaymentTracking || salesSummary.value.pendingInvoiceCount > 0) {
    cols.push({
      name: 'paymentStatus',
      label: 'Pago / Estado',
      field: 'paymentStatus',
      align: 'center',
    });
  }

  cols.push(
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
  );

  return cols;
});
</script>

<style>
.hidden {
  display: none;
}
</style>
