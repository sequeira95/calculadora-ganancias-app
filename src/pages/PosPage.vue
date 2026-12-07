<template>
  <q-page class="q-pa-md">
    <!-- Pestañas rápidas en Móvil para alternar entre Catálogo y Carrito sin scroll infinito -->
    <div class="lt-md q-mb-sm">
      <q-btn-toggle
        v-model="mobileTab"
        spread
        no-caps
        unelevated
        rounded
        toggle-color="primary"
        :color="$q.dark.isActive ? 'grey-9' : 'grey-2'"
        :text-color="$q.dark.isActive ? 'grey-3' : 'grey-8'"
        :options="[
          { label: 'Productos', value: 'catalog', icon: 'inventory_2' },
          {
            label: `Venta Actual (${totalItemsInCart})`,
            value: 'cart',
            icon: 'shopping_cart',
          },
        ]"
      />
    </div>

    <div class="row q-col-gutter-md">
      <!-- Catálogo de Productos para Venta Rápida -->
      <div
        v-show="$q.screen.gt.sm || mobileTab === 'catalog'"
        class="col-12 col-md-7 col-lg-8"
        :style="$q.screen.lt.md && cartItems.length > 0 ? 'padding-bottom: 74px' : ''"
      >
        <q-card flat bordered class="q-mb-md">
          <q-card-section class="q-pb-sm">
            <div class="row q-col-gutter-sm items-center">
              <div class="col-12 col-sm-5">
                <q-input
                  v-model="searchTerm"
                  outlined
                  dense
                  clearable
                  :placeholder="$t('pos.searchPlaceholder')"
                >
                  <template v-slot:prepend>
                    <q-icon name="search" />
                  </template>
                </q-input>
              </div>
              <div class="col-7 col-sm-4">
                <q-select
                  v-model="selectedCategory"
                  :options="categoryOptions"
                  :label="$t('settings.categoriesTitle')"
                  outlined
                  dense
                  emit-value
                  map-options
                />
              </div>
              <div class="col-5 col-sm-3">
                <q-btn
                  color="secondary"
                  icon="bolt"
                  :label="$t('pos.quickItem')"
                  no-caps
                  unelevated
                  class="full-width"
                  @click="openQuickItemDialog"
                >
                  <q-tooltip>{{ $t('pos.quickItemTooltip') }}</q-tooltip>
                </q-btn>
              </div>
            </div>
          </q-card-section>
        </q-card>

        <div v-if="filteredProducts.length === 0" class="text-center text-grey q-py-xl">
          <q-icon name="inventory_2" size="48px" class="q-mb-sm" />
          <div>No se encontraron productos disponibles.</div>
          <div class="row justify-center q-gutter-sm q-mt-sm">
            <q-btn
              flat
              no-caps
              color="primary"
              label="Ir a Inventario"
              to="/"
            />
            <q-btn
              outline
              no-caps
              color="secondary"
              icon="bolt"
              label="Agregar Ítem Rápido"
              @click="openQuickItemDialog"
            />
          </div>
        </div>

        <div v-else class="row q-col-gutter-sm">
          <div
            v-for="product in filteredProducts"
            :key="product.id ?? product.nombre"
            class="col-6 col-sm-4 col-lg-3"
          >
            <q-card
              flat
              bordered
              class="cursor-pointer full-height column justify-between pos-product-card"
              :class="[
                getCartQty(product.id) > 0 ? 'border-primary' : '',
                $q.dark.isActive ? 'bg-dark' : 'bg-white',
              ]"
              @click="addToCart(product)"
            >
              <q-card-section class="q-pa-sm">
                <div class="row items-start justify-between no-wrap q-mb-xs">
                  <div
                    class="soft-icon-box text-weight-bold"
                    :class="
                      resolveProductCategory(product).separateAccounting
                        ? 'kpi-pill--accent'
                        : 'kpi-pill--primary'
                    "
                    style="width: 32px; height: 32px; font-size: 0.85rem"
                  >
                    {{ product.nombre.charAt(0).toUpperCase() || 'P' }}
                  </div>
                  <q-badge
                    v-if="getCartQty(product.id) > 0"
                    color="primary"
                    rounded
                    :label="`${getCartQty(product.id)} en carrito`"
                  />
                </div>

                <div
                  class="text-subtitle2 text-weight-bold ellipsis-2-lines q-mt-xs"
                  :class="$q.dark.isActive ? 'text-grey-2' : 'text-grey-9'"
                >
                  {{ product.nombre }}
                </div>

                <div class="row items-center q-gutter-xs q-mt-xs">
                  <span
                    class="kpi-pill"
                    :class="
                      resolveProductCategory(product).separateAccounting
                        ? 'kpi-pill--accent'
                        : 'kpi-pill--neutral'
                    "
                    style="padding: 2px 7px; font-size: 0.68rem"
                  >
                    {{ resolveProductCategory(product).name }}
                  </span>
                  <span
                    v-if="settings.trackInventoryStock"
                    class="kpi-pill"
                    :class="
                      product.cantidadInventario <= 0 ? 'kpi-pill--negative' : 'kpi-pill--positive'
                    "
                    style="padding: 2px 7px; font-size: 0.68rem"
                  >
                    Stock: {{ product.cantidadInventario }}
                  </span>
                </div>
              </q-card-section>

              <q-card-section class="q-pa-sm q-pt-none row items-center justify-between">
                <span class="text-subtitle1 text-weight-bold text-primary tabular-nums">
                  {{ formatCurrency(product.precioVentaUnitario) }}
                </span>
                <div
                  class="soft-icon-box kpi-pill--primary"
                  style="width: 30px; height: 30px; border-radius: 8px"
                >
                  <q-icon name="add" size="18px" />
                </div>
              </q-card-section>
            </q-card>
          </div>
        </div>
      </div>

      <!-- Carrito de Venta Actual -->
      <div
        v-show="$q.screen.gt.sm || mobileTab === 'cart'"
        class="col-12 col-md-5 col-lg-4"
      >
        <q-btn
          v-if="$q.screen.lt.md"
          flat
          dense
          no-caps
          color="primary"
          icon="arrow_back"
          label="Seguir agregando productos"
          class="q-mb-xs"
          @click="mobileTab = 'catalog'"
        />
        <q-card flat bordered>
          <q-card-section class="row items-center justify-between bg-primary text-white">
            <div class="row items-center">
              <q-icon name="shopping_cart" size="sm" class="q-mr-sm" />
              <div class="text-subtitle1 text-weight-bold">
                {{ $t('pos.currentSale', { count: totalItemsInCart }) }}
              </div>
            </div>
            <div class="row items-center q-gutter-xs">
              <q-btn
                v-if="canViewCostsAndProfits"
                flat
                round
                dense
                size="sm"
                :icon="showInternalProfit ? 'visibility' : 'visibility_off'"
                @click="showInternalProfit = !showInternalProfit"
              >
                <q-tooltip>
                  {{
                    showInternalProfit
                      ? 'Ocultar ganancia interna'
                      : 'Ver ganancia interna de esta venta'
                  }}
                </q-tooltip>
              </q-btn>
              <q-btn
                v-if="cartItems.length > 0"
                flat
                round
                dense
                size="sm"
                icon="delete_sweep"
                @click="clearCart"
              >
                <q-tooltip>Vaciar carrito</q-tooltip>
              </q-btn>
            </div>
          </q-card-section>

          <q-card-section v-if="cartItems.length === 0" class="text-center text-grey q-py-xl">
            <q-icon name="touch_app" size="42px" class="q-mb-xs" />
            <div>Toca cualquier producto o usa <strong>Ítem Rápido</strong>.</div>
          </q-card-section>

          <q-list v-else separator style="max-height: 340px; overflow-y: auto">
            <q-item v-for="item in cartItems" :key="item.cartKey">
              <q-item-section>
                <q-item-label class="text-weight-medium row items-center no-wrap q-gutter-x-xs">
                  <span class="ellipsis">{{ item.nombre }}</span>
                  <q-badge v-if="item.productId === 0" color="secondary" outline label="Libre" />
                </q-item-label>
                <q-item-label caption class="row items-center q-gutter-x-xs">
                  <span>{{ formatCurrency(item.unitPrice) }} c/u</span>
                  <span v-if="item.comment" class="text-italic text-grey-6">· {{ item.comment }}</span>
                </q-item-label>
              </q-item-section>

              <q-item-section side>
                <div class="row items-center no-wrap q-gutter-x-xs">
                  <q-btn
                    dense
                    round
                    flat
                    size="sm"
                    icon="remove"
                    @click="decrementCartItem(item.cartKey)"
                  />
                  <q-input
                    :model-value="String(item.quantity)"
                    @update:model-value="(val) => updateCartQty(item.cartKey, val)"
                    @keydown="onNumericKeydown"
                    type="text"
                    inputmode="numeric"
                    dense
                    outlined
                    style="width: 54px"
                    input-class="text-center"
                  />
                  <q-btn
                    dense
                    round
                    flat
                    size="sm"
                    icon="add"
                    @click="incrementCartItem(item.cartKey)"
                  />
                </div>
              </q-item-section>

              <q-item-section side class="text-right" style="min-width: 66px">
                <div class="text-weight-bold text-body2 tabular-nums">
                  {{ formatCurrency(item.unitPrice * item.quantity) }}
                </div>
              </q-item-section>

              <q-item-section side class="q-pl-xs">
                <div class="row no-wrap">
                  <q-btn
                    flat
                    round
                    dense
                    size="sm"
                    color="primary"
                    icon="edit"
                    @click="openEditCartItem(item)"
                  >
                    <q-tooltip>Ajustar precio / costo / nota solo para esta venta</q-tooltip>
                  </q-btn>
                  <q-btn
                    flat
                    round
                    dense
                    size="sm"
                    color="negative"
                    icon="close"
                    @click="removeFromCart(item.cartKey)"
                  >
                    <q-tooltip>Quitar este producto</q-tooltip>
                  </q-btn>
                </div>
              </q-item-section>
            </q-item>
          </q-list>

          <q-separator />

          <q-card-section class="q-gutter-sm">
            <DatePicker v-model="saleDate" :label="$t('pos.saleDate')" dense />

            <q-input
              v-model="customerName"
              :label="$t('pos.customerName')"
              outlined
              dense
              clearable
            >
              <template v-slot:prepend>
                <q-icon name="person" />
              </template>
              <template v-slot:append v-if="savedCustomers.length > 0">
                <q-btn flat round dense icon="contacts" color="primary">
                  <q-tooltip>{{ $t('customers.pickFromDirectory') }}</q-tooltip>
                  <q-menu>
                    <q-list style="min-width: 220px; max-height: 240px" class="scroll">
                      <q-item-label header class="q-py-xs">
                        {{ $t('customers.pickFromDirectory') }}
                      </q-item-label>
                      <q-item
                        v-for="cust in savedCustomers"
                        :key="cust.id ?? cust.name"
                        clickable
                        v-close-popup
                        @click="selectSavedCustomer(cust)"
                      >
                        <q-item-section>
                          <q-item-label>{{ cust.name }}</q-item-label>
                          <q-item-label v-if="cust.phone" caption>{{ cust.phone }}</q-item-label>
                        </q-item-section>
                      </q-item>
                    </q-list>
                  </q-menu>
                </q-btn>
              </template>
            </q-input>

            <q-input
              v-if="settings.enableReceipts"
              v-model="customerPhone"
              :label="$t('pos.customerPhone')"
              outlined
              dense
              clearable
            >
              <template v-slot:prepend>
                <q-icon name="phone" />
              </template>
            </q-input>

            <q-checkbox
              v-if="canSaveNewCustomer"
              v-model="saveCustomerToDirectory"
              :label="$t('customers.saveFromPos')"
              dense
            />

            <!-- Métodos de pago y Fiados (si está habilitado en Configuración) -->
            <div v-if="settings.enablePaymentTracking" class="row q-col-gutter-xs">
              <div class="col-6">
                <q-select
                  v-model="paymentMethod"
                  :options="settings.paymentMethods"
                  :label="$t('pos.paymentMethod')"
                  outlined
                  dense
                />
              </div>
              <div class="col-6">
                <q-select
                  v-model="paymentStatus"
                  :options="[
                    { label: $t('pos.paidFull'), value: 'paid' },
                    { label: $t('pos.pendingCredit'), value: 'pending' },
                    { label: $t('pos.partialPayment'), value: 'partial' },
                  ]"
                  :label="$t('pos.paymentStatus')"
                  outlined
                  dense
                  emit-value
                  map-options
                />
              </div>
              <div v-if="paymentStatus === 'partial'" class="col-12 q-mt-xs">
                <NumericInput
                  v-model="partialAmountPaid"
                  :label="$t('pos.amountPaidToday')"
                  format="currency"
                />
              </div>
            </div>

            <q-checkbox
              v-if="settings.enableReceipts"
              v-model="openReceiptAfterSave"
              :label="$t('pos.showReceiptOnSave')"
              dense
            />

            <div
              class="q-pa-sm rounded-borders q-mt-sm"
              :class="$q.dark.isActive ? 'bg-grey-9' : 'bg-grey-2'"
            >
              <div
                v-if="showInternalProfit"
                class="row justify-between text-caption text-positive q-mb-xs"
              >
                <span>{{ $t('pos.estimatedProfit') }}</span>
                <strong class="tabular-nums">{{ formatCurrency(cartTotalProfit) }}</strong>
              </div>
              <div class="row justify-between items-center text-h6 text-weight-bold">
                <span>{{ $t('pos.totalToCharge') }}</span>
                <span class="text-primary tabular-nums">{{ formatCurrency(cartTotalAmount) }}</span>
              </div>
              <div
                v-if="settings.enableMultiCurrency"
                class="row justify-between items-center text-caption text-grey-7 q-mt-xs"
              >
                <span>{{ $t('pos.equivalentRate', { rate: settings.exchangeRate }) }}</span>
                <strong class="tabular-nums">{{
                  formatSecondaryCurrency(cartTotalAmount)
                }}</strong>
              </div>
            </div>

            <q-btn
              color="positive"
              icon="check_circle"
              :label="$t('pos.saveSale')"
              no-caps
              unelevated
              class="full-width q-py-sm text-weight-bold"
              :disable="cartItems.length === 0"
              :loading="isSaving"
              @click="handleCheckout"
            />
          </q-card-section>
        </q-card>
      </div>
    </div>

    <!-- Modal de Ajuste Rápido de Ítem en Carrito (solo para esta venta) -->
    <q-dialog v-model="isEditCartItemVisible">
      <q-card style="width: 420px; max-width: 94vw">
        <q-card-section class="bg-primary text-white row items-center justify-between q-py-sm q-px-md">
          <div>
            <div class="text-h6">Ajustar Ítem para esta Venta</div>
            <div class="text-caption">No modifica el precio base de tu inventario</div>
          </div>
          <q-btn icon="close" flat round dense v-close-popup />
        </q-card-section>
        <q-form @submit.prevent="saveEditedCartItem">
          <q-card-section class="q-pa-md">
            <div class="row q-col-gutter-sm">
              <div class="col-12">
                <q-input
                  v-model="editCartForm.nombre"
                  label="Nombre / Descripción"
                  outlined
                  dense
                  hide-bottom-space
                  :rules="[(val) => !!val || 'El nombre es requerido']"
                />
              </div>
              <div v-if="canViewCostsAndProfits" class="col-6">
                <NumericInput
                  v-model="editCartForm.unitCost"
                  label="Costo Unit. (puede ser 0)"
                  format="currency"
                />
              </div>
              <div :class="canViewCostsAndProfits ? 'col-6' : 'col-12'">
                <NumericInput
                  v-model="editCartForm.unitPrice"
                  label="Precio de Venta Unit."
                  format="currency"
                />
              </div>
              <div class="col-12">
                <q-input
                  v-model="editCartForm.comment"
                  label="Nota / Detalle (Ej. Talla M, tela azul)"
                  outlined
                  dense
                  clearable
                />
              </div>
              <div class="col-12">
                <q-checkbox
                  v-model="editCartForm.isCustom"
                  label="Contabilizar en balance separado"
                  dense
                />
              </div>
            </div>
          </q-card-section>
          <q-separator />
          <q-card-actions align="right" class="q-px-md q-py-sm">
            <q-btn flat label="Cancelar" color="grey-7" v-close-popup />
            <q-btn type="submit" color="primary" label="Aplicar a esta Venta" />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>

    <!-- Modal de Ítem Rápido / Venta Libre -->
    <q-dialog v-model="isQuickItemDialogVisible">
      <q-card style="width: 420px; max-width: 94vw">
        <q-card-section class="bg-secondary text-white row items-center justify-between q-py-sm q-px-md">
          <div>
            <div class="text-h6">Agregar Ítem Rápido</div>
            <div class="text-caption">Cobra trabajos o productos únicos sin llenar tu inventario</div>
          </div>
          <q-btn icon="close" flat round dense v-close-popup />
        </q-card-section>
        <q-form @submit.prevent="addQuickItemToCart">
          <q-card-section class="q-pa-md">
            <div class="row q-col-gutter-sm">
              <div class="col-12">
                <q-input
                  v-model="quickItemForm.nombre"
                  label="Nombre / Trabajo realizado"
                  placeholder="Ej. Vestido a medida, Arreglo, Envío..."
                  outlined
                  dense
                  autofocus
                  hide-bottom-space
                  :rules="[(val) => !!val || 'El nombre es requerido']"
                />
              </div>
              <div class="col-4">
                <NumericInput
                  v-model="quickItemForm.quantity"
                  label="Cant."
                  format="integer"
                />
              </div>
              <div class="col-4">
                <NumericInput
                  v-model="quickItemForm.unitCost"
                  label="Costo Unit."
                  format="currency"
                />
              </div>
              <div class="col-4">
                <NumericInput
                  v-model="quickItemForm.unitPrice"
                  label="Precio Venta"
                  format="currency"
                />
              </div>
              <div class="col-12">
                <q-input
                  v-model="quickItemForm.comment"
                  label="Nota / Detalle (Opcional)"
                  outlined
                  dense
                />
              </div>
              <div class="col-12">
                <q-checkbox
                  v-model="quickItemForm.isCustom"
                  label="Contabilizar en balance separado (por defecto suma al general)"
                  dense
                />
              </div>
            </div>
          </q-card-section>
          <q-separator />
          <q-card-actions align="right" class="q-px-md q-py-sm">
            <q-btn flat label="Cancelar" color="grey-7" v-close-popup />
            <q-btn type="submit" color="secondary" icon="add" label="Añadir al Carrito" />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>

    <ReceiptDialog v-model="isReceiptDialogVisible" :sale="lastSavedSale" />

    <!-- Barra flotante de resumen del carrito en Móvil (evita bajar por toda la lista) -->
    <div
      v-if="$q.screen.lt.md && mobileTab === 'catalog' && cartItems.length > 0"
      class="pos-mobile-cart-bar shadow-6 row items-center justify-between q-px-md q-py-sm"
      :class="$q.dark.isActive ? 'bg-grey-10 text-white' : 'bg-primary text-white'"
    >
      <div class="row items-center no-wrap q-gutter-x-sm">
        <q-icon name="shopping_cart" size="22px" />
        <div>
          <div class="text-caption" style="line-height: 1.1; opacity: 0.9">
            {{ totalItemsInCart }} {{ totalItemsInCart === 1 ? 'ítem' : 'ítems' }}
          </div>
          <div class="text-subtitle1 text-weight-bold tabular-nums" style="line-height: 1.2">
            {{ formatCurrency(cartTotalAmount) }}
          </div>
        </div>
      </div>
      <q-btn
        unelevated
        rounded
        no-caps
        color="white"
        text-color="primary"
        icon-right="arrow_forward"
        label="Ver Venta / Cobrar"
        @click="openMobileCart"
      />
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { useQuasar } from 'quasar';
import { useI18n } from 'vue-i18n';
import { db } from 'src/utils/db';
import type { Customer, PaymentStatus, Product, Sale } from 'src/types/models';
import DatePicker from 'src/components/DatePicker.vue';
import NumericInput from 'src/components/NumericInput.vue';
import ReceiptDialog from 'src/components/ReceiptDialog.vue';
import { useSettings } from 'src/composables/useSettings';
import { useAuth } from 'src/composables/useAuth';
import { recordSale } from 'src/utils/salesService';
import { generateItemId } from 'src/utils/calculations';
import { formatCurrency, formatSecondaryCurrency } from 'src/utils/formatters';
import { showErrorNotification, showSuccessNotification } from 'src/utils/notifications';

interface PosCartItem {
  cartKey: string;
  productId: number;
  nombre: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  isCustom: boolean;
  categoryId?: string;
  comment?: string;
  cantidadInventario: number;
}

const $q = useQuasar();
const { t } = useI18n();
const { settings, resolveProductCategory } = useSettings();
const { canViewCostsAndProfits } = useAuth();

const products = ref<Product[]>([]);
const savedCustomers = ref<Customer[]>([]);
const searchTerm = ref('');
const selectedCategory = ref('all');
const cartItems = ref<PosCartItem[]>([]);
const mobileTab = ref<'catalog' | 'cart'>('catalog');

function openMobileCart() {
  mobileTab.value = 'cart';
  if (typeof window !== 'undefined') {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

const saleDate = ref<number>(Date.now());
const customerName = ref('');
const customerPhone = ref('');
const saveCustomerToDirectory = ref(false);
const paymentMethod = ref('Efectivo');
const paymentStatus = ref<PaymentStatus>('paid');
const partialAmountPaid = ref(0);
const openReceiptAfterSave = ref(false);
// Ganancia oculta por defecto en el mostrador POS para privacidad frente al cliente
const showInternalProfit = ref(false);
const isSaving = ref(false);

const isReceiptDialogVisible = ref(false);
const lastSavedSale = ref<Sale | null>(null);

// Modal ajuste por ítem en carrito
const isEditCartItemVisible = ref(false);
const editingCartKey = ref<string | null>(null);
const editCartForm = ref({
  nombre: '',
  unitCost: 0,
  unitPrice: 0,
  comment: '',
  isCustom: false,
});

// Modal ítem rápido / libre
const isQuickItemDialogVisible = ref(false);
const quickItemForm = ref({
  nombre: '',
  quantity: 1,
  unitCost: 0,
  unitPrice: 0,
  comment: '',
  isCustom: false,
});

async function loadProducts() {
  const [allProds, allCusts] = await Promise.all([
    db.products.toArray(),
    db.customers.orderBy('name').toArray(),
  ]);
  products.value = allProds;
  savedCustomers.value = allCusts;
}

const canSaveNewCustomer = computed(() => {
  const cleanName = customerName.value.trim().toLowerCase();
  if (!cleanName || cleanName === 'desconocido') return false;
  return !savedCustomers.value.some((c) => c.name.trim().toLowerCase() === cleanName);
});

function selectSavedCustomer(customer: Customer) {
  customerName.value = customer.name;
  if (customer.phone) {
    customerPhone.value = customer.phone;
  }
  saveCustomerToDirectory.value = false;
}

onMounted(() => {
  void loadProducts();
});

const categoryOptions = computed(() => [
  { label: t('pos.allCategories'), value: 'all' },
  ...settings.value.categories.map((c) => ({ label: c.name, value: c.id })),
]);

const filteredProducts = computed(() => {
  const term = searchTerm.value.trim().toLowerCase();
  return products.value.filter((p) => {
    const matchesTerm = !term || p.nombre.toLowerCase().includes(term);
    if (!matchesTerm) return false;
    if (selectedCategory.value === 'all') return true;
    return resolveProductCategory(p).id === selectedCategory.value;
  });
});

function getCartQty(productId?: number): number {
  if (typeof productId !== 'number') return 0;
  return cartItems.value
    .filter((item) => item.productId === productId)
    .reduce((sum, item) => sum + item.quantity, 0);
}

function addToCart(product: Product) {
  if (typeof product.id !== 'number') return;
  const key = `prod_${product.id}`;
  const existing = cartItems.value.find((i) => i.cartKey === key);
  if (existing) {
    existing.quantity += 1;
    return;
  }
  cartItems.value.push({
    cartKey: key,
    productId: product.id,
    nombre: product.nombre,
    quantity: 1,
    unitPrice: product.precioVentaUnitario,
    unitCost: product.costoUnitario,
    isCustom: !!product.isCustom,
    ...(product.categoryId ? { categoryId: product.categoryId } : {}),
    cantidadInventario: product.cantidadInventario,
  });
}

function incrementCartItem(cartKey: string) {
  const item = cartItems.value.find((i) => i.cartKey === cartKey);
  if (item) item.quantity += 1;
}

function decrementCartItem(cartKey: string) {
  const idx = cartItems.value.findIndex((i) => i.cartKey === cartKey);
  if (idx === -1) return;
  const item = cartItems.value[idx]!;
  if (item.quantity <= 1) {
    cartItems.value.splice(idx, 1);
  } else {
    item.quantity -= 1;
  }
}

function updateCartQty(cartKey: string, rawVal: string | number | null) {
  const item = cartItems.value.find((i) => i.cartKey === cartKey);
  if (!item) return;
  const digits = String(rawVal ?? '').replace(/\D/g, '');
  const parsed = parseInt(digits, 10);
  item.quantity = !digits || Number.isNaN(parsed) || parsed <= 0 ? 1 : parsed;
}

function removeFromCart(cartKey: string) {
  cartItems.value = cartItems.value.filter((i) => i.cartKey !== cartKey);
}

function clearCart() {
  cartItems.value = [];
}

function openEditCartItem(item: PosCartItem) {
  editingCartKey.value = item.cartKey;
  editCartForm.value = {
    nombre: item.nombre,
    unitCost: item.unitCost,
    unitPrice: item.unitPrice,
    comment: item.comment || '',
    isCustom: item.isCustom,
  };
  isEditCartItemVisible.value = true;
}

function saveEditedCartItem() {
  if (!editingCartKey.value) return;
  const item = cartItems.value.find((i) => i.cartKey === editingCartKey.value);
  if (item) {
    item.nombre = editCartForm.value.nombre.trim() || item.nombre;
    item.unitCost = Math.max(0, editCartForm.value.unitCost);
    item.unitPrice = Math.max(0, editCartForm.value.unitPrice);
    item.comment = editCartForm.value.comment.trim();
    item.isCustom = editCartForm.value.isCustom;
  }
  isEditCartItemVisible.value = false;
  editingCartKey.value = null;
}

function openQuickItemDialog() {
  quickItemForm.value = {
    nombre: '',
    quantity: 1,
    unitCost: 0,
    unitPrice: 0,
    comment: '',
    isCustom: false,
  };
  isQuickItemDialogVisible.value = true;
}

function addQuickItemToCart() {
  const nombre = quickItemForm.value.nombre.trim();
  if (!nombre) return;
  if (quickItemForm.value.unitPrice <= 0) {
    showErrorNotification('El precio de venta debe ser mayor a 0.');
    return;
  }

  cartItems.value.push({
    cartKey: generateItemId('free'),
    productId: 0,
    nombre,
    quantity: Math.max(1, quickItemForm.value.quantity || 1),
    unitCost: Math.max(0, quickItemForm.value.unitCost),
    unitPrice: Math.max(0, quickItemForm.value.unitPrice),
    isCustom: quickItemForm.value.isCustom,
    ...(quickItemForm.value.comment.trim()
      ? { comment: quickItemForm.value.comment.trim() }
      : {}),
    cantidadInventario: 0,
  });

  isQuickItemDialogVisible.value = false;
  showSuccessNotification(`"${nombre}" añadido al carrito.`);
}

function onNumericKeydown(evt: KeyboardEvent) {
  if (
    !/^[0-9]$/.test(evt.key) &&
    !['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab', 'Enter'].includes(evt.key)
  ) {
    evt.preventDefault();
  }
}

const totalItemsInCart = computed(() =>
  cartItems.value.reduce((acc, item) => acc + item.quantity, 0),
);

const cartTotalAmount = computed(() =>
  cartItems.value.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0),
);

const cartTotalProfit = computed(() =>
  cartItems.value.reduce((acc, item) => acc + (item.unitPrice - item.unitCost) * item.quantity, 0),
);

async function handleCheckout() {
  if (cartItems.value.length === 0) return;
  isSaving.value = true;
  try {
    const productsPayload: Product[] = cartItems.value.map((item) => ({
      ...(item.productId > 0 ? { id: item.productId } : {}),
      nombre: item.nombre,
      cantidadInventario: item.cantidadInventario,
      costoUnitario: item.unitCost,
      precioVentaUnitario: item.unitPrice,
      cantidadVendida: item.quantity,
      isCustom: item.isCustom,
      ...(item.categoryId ? { categoryId: item.categoryId } : {}),
      ...(item.comment ? { comment: item.comment } : {}),
    }));

    const result = await recordSale({
      products: productsPayload,
      saleDate: saleDate.value,
      customerName: customerName.value,
      customerPhone: customerPhone.value,
      ...(settings.value.enablePaymentTracking
        ? {
            paymentMethod: paymentMethod.value,
            paymentStatus: paymentStatus.value,
            amountPaid: partialAmountPaid.value,
          }
        : {}),
    });

    if (saveCustomerToDirectory.value && canSaveNewCustomer.value) {
      await db.customers.add({
        name: customerName.value.trim(),
        ...(customerPhone.value.trim() ? { phone: customerPhone.value.trim() } : {}),
        updatedAt: Date.now(),
      });
    }

    showSuccessNotification('Venta registrada con éxito.');
    clearCart();
    mobileTab.value = 'catalog';
    customerName.value = '';
    customerPhone.value = '';
    saveCustomerToDirectory.value = false;
    paymentStatus.value = 'paid';
    partialAmountPaid.value = 0;
    saleDate.value = Date.now();
    await loadProducts();

    if (settings.value.enableReceipts && openReceiptAfterSave.value) {
      lastSavedSale.value = result.sale;
      isReceiptDialogVisible.value = true;
    }
  } catch (err) {
    showErrorNotification(err instanceof Error ? err.message : 'Error al registrar la venta.');
  } finally {
    isSaving.value = false;
  }
}
</script>

<style scoped>
.tabular-nums {
  font-variant-numeric: tabular-nums;
}
.border-primary {
  border-color: var(--q-primary) !important;
  border-width: 2px !important;
}
.pos-product-card {
  transition: transform 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease;
}
.pos-product-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 6px 14px rgba(15, 23, 42, 0.08);
}
.pos-mobile-cart-bar {
  position: fixed;
  left: 12px;
  right: 12px;
  bottom: 62px;
  z-index: 1500;
  border-radius: 14px;
}
</style>
