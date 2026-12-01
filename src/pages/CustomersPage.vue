<template>
  <q-page class="q-pa-md">
    <div class="row items-center justify-between q-mb-md q-gutter-y-sm">
      <div>
        <div class="text-h5 text-weight-bold">{{ $t('customers.title') }}</div>
        <div class="text-caption text-grey-6">{{ $t('customers.subtitle') }}</div>
      </div>
      <q-btn
        color="primary"
        icon="person_add"
        :label="$t('customers.addCustomer')"
        no-caps
        @click="openCustomerForm()"
      />
    </div>

    <q-card flat bordered class="q-mb-md">
      <q-card-section class="row items-center justify-between q-gutter-y-sm">
        <div class="col-12 col-sm-5">
          <q-input
            v-model="searchTerm"
            outlined
            dense
            clearable
            :placeholder="$t('customers.searchPlaceholder')"
          >
            <template v-slot:prepend>
              <q-icon name="search" />
            </template>
          </q-input>
        </div>

        <div class="row q-gutter-xs">
          <span class="kpi-pill kpi-pill--primary tabular-nums">
            <q-icon name="groups" size="15px" />
            <span>{{ $t('nav.customers') }}:</span>
            <strong>{{ metricsList.length }}</strong>
          </span>
          <span
            v-if="totalReceivableAll > 0"
            class="kpi-pill kpi-pill--warning tabular-nums"
          >
            <q-icon name="pending_actions" size="15px" />
            <span>{{ $t('customers.pendingDebt') }}:</span>
            <strong>{{ formatCurrency(totalReceivableAll) }}</strong>
          </span>
        </div>
      </q-card-section>
    </q-card>

    <div v-if="isLoading" class="text-center q-py-xl">
      <q-spinner color="primary" size="36px" />
    </div>

    <div v-else-if="filteredMetrics.length === 0" class="text-center text-grey q-py-xl">
      <q-icon name="person_search" size="48px" class="q-mb-sm" />
      <div>{{ $t('customers.empty') }}</div>
    </div>

    <div v-else class="row q-col-gutter-md">
      <div
        v-for="entry in filteredMetrics"
        :key="entry.customer.id ?? entry.customer.name"
        class="col-12 col-sm-6 col-md-4"
      >
        <q-card flat bordered class="full-height column justify-between">
          <q-card-section class="q-pb-sm">
            <div class="row items-start justify-between no-wrap">
              <div class="row items-center no-wrap q-gutter-x-sm col">
                <div
                  class="soft-icon-box kpi-pill--primary text-weight-bold"
                  style="width: 38px; height: 38px"
                >
                  {{ entry.customer.name.charAt(0).toUpperCase() || 'C' }}
                </div>
                <div class="col">
                  <div class="text-subtitle1 text-weight-bold ellipsis">
                    {{ entry.customer.name }}
                  </div>
                  <div class="text-caption text-grey-6 ellipsis">
                    {{ entry.customer.phone || $t('customers.invoicesCount', { count: entry.invoiceCount }) }}
                  </div>
                </div>
              </div>
              <div class="row no-wrap">
                <q-btn
                  flat
                  round
                  dense
                  size="sm"
                  color="primary"
                  icon="edit"
                  @click="openCustomerForm(entry.customer)"
                />
                <q-btn
                  flat
                  round
                  dense
                  size="sm"
                  color="negative"
                  icon="delete"
                  @click="openDeleteDialog(entry.customer.id)"
                />
              </div>
            </div>

            <div
              v-if="entry.customer.notes"
              class="text-caption text-grey-7 q-mt-sm ellipsis-2-lines"
            >
              {{ entry.customer.notes }}
            </div>
          </q-card-section>

          <q-separator />

          <q-card-section class="q-py-sm row items-center justify-between">
            <div>
              <div class="text-caption text-grey-6">{{ $t('customers.totalBought') }}</div>
              <div class="text-subtitle2 text-weight-bold tabular-nums">
                {{ formatCurrency(entry.totalPurchased) }}
              </div>
            </div>

            <div class="text-right">
              <span
                class="kpi-pill tabular-nums"
                :class="entry.totalPendingDebt > 0 ? 'kpi-pill--warning' : 'kpi-pill--positive'"
              >
                <span v-if="entry.totalPendingDebt > 0">
                  {{ $t('customers.pendingDebt') }}:
                  <strong>{{ formatCurrency(entry.totalPendingDebt) }}</strong>
                </span>
                <span v-else>{{ $t('customers.upToDate') }}</span>
              </span>
            </div>
          </q-card-section>

          <q-card-actions v-if="entry.customer.phone || entry.totalPendingDebt > 0" align="right" class="q-pt-none">
            <q-btn
              v-if="entry.customer.phone"
              flat
              dense
              no-caps
              color="positive"
              icon="chat"
              label="WhatsApp"
              @click="openWhatsAppChat(entry.customer.phone)"
            />
            <q-btn
              v-if="entry.totalPendingDebt > 0"
              flat
              dense
              no-caps
              color="primary"
              icon="receipt"
              :label="$t('nav.invoicesShort')"
              to="/sales-history"
            />
          </q-card-actions>
        </q-card>
      </div>
    </div>

    <!-- Modal Crear / Editar Cliente -->
    <q-dialog v-model="isFormVisible">
      <q-card style="width: 420px; max-width: 94vw">
        <q-card-section class="bg-primary text-white row items-center justify-between q-py-sm q-px-md">
          <div class="text-h6">
            {{ form.id ? $t('customers.editCustomer') : $t('customers.addCustomer') }}
          </div>
          <q-btn icon="close" flat round dense v-close-popup />
        </q-card-section>

        <q-form @submit.prevent="saveCustomer">
          <q-card-section class="q-pa-md">
            <div class="row q-col-gutter-sm">
              <div class="col-12">
                <q-input
                  v-model="form.name"
                  :label="$t('customers.nameLabel')"
                  outlined
                  dense
                  autofocus
                  hide-bottom-space
                  :rules="[(val) => !!val || 'Requerido']"
                />
              </div>
              <div class="col-12">
                <q-input
                  v-model="form.phone"
                  :label="$t('customers.phoneLabel')"
                  outlined
                  dense
                  clearable
                >
                  <template v-slot:prepend>
                    <q-icon name="phone" />
                  </template>
                </q-input>
              </div>
              <div class="col-12">
                <q-input
                  v-model="form.notes"
                  :label="$t('customers.notesLabel')"
                  outlined
                  dense
                  type="textarea"
                  rows="2"
                />
              </div>
            </div>
          </q-card-section>

          <q-separator />

          <q-card-actions align="right" class="q-px-md q-py-sm">
            <q-btn flat :label="$t('common.cancel')" color="grey-7" v-close-popup />
            <q-btn type="submit" color="primary" :label="$t('common.save')" />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>

    <!-- Confirmar Borrado -->
    <q-dialog v-model="isDeleteVisible">
      <q-card>
        <q-card-section class="row items-center">
          <q-avatar icon="warning" color="negative" text-color="white" />
          <span class="q-ml-sm">{{ $t('customers.deleteConfirm') }}</span>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat :label="$t('common.cancel')" v-close-popup />
          <q-btn flat :label="$t('common.delete')" color="negative" @click="confirmDelete" />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { db } from 'src/utils/db';
import type { Customer, Sale } from 'src/types/models';
import { computeCustomerMetrics } from 'src/utils/cashRegisterService';
import { formatCurrency } from 'src/utils/formatters';
import { sanitizePhoneForWhatsApp } from 'src/utils/receiptService';
import { showErrorNotification, showSuccessNotification } from 'src/utils/notifications';

const isLoading = ref(true);
const customers = ref<Customer[]>([]);
const sales = ref<Sale[]>([]);
const searchTerm = ref('');

const isFormVisible = ref(false);
const form = ref<{ id: number | undefined; name: string; phone: string; notes: string }>({
  id: undefined,
  name: '',
  phone: '',
  notes: '',
});

const isDeleteVisible = ref(false);
const customerToDeleteId = ref<number | null>(null);

async function loadData() {
  isLoading.value = true;
  try {
    const [allCustomers, allSales] = await Promise.all([
      db.customers.orderBy('name').toArray(),
      db.sales.toArray(),
    ]);
    customers.value = allCustomers;
    sales.value = allSales;
  } catch {
    showErrorNotification('Error al cargar clientes.');
  } finally {
    isLoading.value = false;
  }
}

onMounted(() => {
  void loadData();
});

const metricsList = computed(() => computeCustomerMetrics(customers.value, sales.value));

const filteredMetrics = computed(() => {
  const term = searchTerm.value.trim().toLowerCase();
  if (!term) return metricsList.value;
  return metricsList.value.filter(
    (m) =>
      m.customer.name.toLowerCase().includes(term) ||
      (m.customer.phone || '').toLowerCase().includes(term),
  );
});

const totalReceivableAll = computed(() =>
  metricsList.value.reduce((acc, m) => acc + m.totalPendingDebt, 0),
);

function openCustomerForm(customer?: Customer) {
  if (customer) {
    form.value = {
      id: customer.id,
      name: customer.name,
      phone: customer.phone || '',
      notes: customer.notes || '',
    };
  } else {
    form.value = { id: undefined, name: '', phone: '', notes: '' };
  }
  isFormVisible.value = true;
}

async function saveCustomer() {
  const name = form.value.name.trim();
  if (!name) return;
  const now = Date.now();
  const payload: Omit<Customer, 'id'> = {
    name,
    ...(form.value.phone.trim() ? { phone: form.value.phone.trim() } : {}),
    ...(form.value.notes.trim() ? { notes: form.value.notes.trim() } : {}),
    updatedAt: now,
  };

  try {
    if (form.value.id !== undefined) {
      await db.customers.update(form.value.id, payload);
      showSuccessNotification('Cliente actualizado.');
    } else {
      await db.customers.add(payload);
      showSuccessNotification('Cliente guardado.');
    }
    isFormVisible.value = false;
    await loadData();
  } catch {
    showErrorNotification('Error al guardar el cliente.');
  }
}

function openDeleteDialog(id?: number) {
  if (typeof id === 'number') {
    customerToDeleteId.value = id;
    isDeleteVisible.value = true;
  }
}

async function confirmDelete() {
  if (customerToDeleteId.value === null) return;
  try {
    await db.customers.delete(customerToDeleteId.value);
    showSuccessNotification('Cliente eliminado.');
    await loadData();
  } catch {
    showErrorNotification('Error al eliminar cliente.');
  } finally {
    isDeleteVisible.value = false;
    customerToDeleteId.value = null;
  }
}

function openWhatsAppChat(phone?: string) {
  const clean = sanitizePhoneForWhatsApp(phone);
  if (!clean) return;
  window.open(`https://wa.me/${clean}`, '_blank', 'noopener,noreferrer');
}
</script>
