<template>
  <q-dialog :model-value="modelValue" @update:model-value="(val) => emit('update:modelValue', val)">
    <q-card v-if="sale" style="width: 100%; max-width: 420px" class="rounded-borders">
      <q-card-section class="row items-center justify-between bg-primary text-white">
        <div class="row items-center">
          <q-icon name="receipt_long" size="sm" class="q-mr-sm" />
          <div class="text-subtitle1 text-weight-bold">Comprobante para Cliente</div>
        </div>
        <q-btn icon="close" flat round dense v-close-popup />
      </q-card-section>

      <q-card-section class="q-pa-md">
        <!-- Vista previa tipo ticket térmico (sin costos ni ganancias) -->
        <div
          class="q-pa-md rounded-borders"
          :class="$q.dark.isActive ? 'bg-grey-9 text-grey-2' : 'bg-grey-2 text-grey-9'"
          style="border: 1px dashed rgba(128, 128, 128, 0.5)"
        >
          <div class="text-center q-mb-sm">
            <div class="text-h6 text-weight-bold">
              {{ settings.businessName || 'Comprobante de Venta' }}
            </div>
            <div class="text-caption text-grey">
              Comprobante {{ sale.id ? `#${String(sale.id).padStart(4, '0')}` : '' }} ·
              {{ formatDate(sale.date, 'DD/MM/YYYY HH:mm') }}
            </div>
            <div class="text-caption">
              Cliente: <strong>{{ sale.customerName }}</strong>
            </div>
          </div>

          <q-separator class="q-my-sm" />

          <div
            v-for="(item, index) in sale.items"
            :key="item.itemId || `${item.productId}-${index}`"
            class="row justify-between items-center q-py-xs text-body2"
          >
            <div class="col-7">
              <span class="text-weight-medium">{{ item.quantity }}x</span> {{ item.nombre }}
              <div class="text-caption text-grey">{{ formatCurrency(item.unitPrice) }} c/u</div>
            </div>
            <div class="col-5 text-right text-weight-bold">
              {{ formatCurrency(item.total) }}
            </div>
          </div>

          <q-separator class="q-my-sm" />

          <div class="row justify-between items-center text-h6 text-weight-bold">
            <span>TOTAL</span>
            <span class="text-primary">{{ formatCurrency(sale.total) }}</span>
          </div>

          <div
            v-if="settings.receiptFooterNote"
            class="text-center text-caption text-grey q-mt-sm"
          >
            {{ settings.receiptFooterNote }}
          </div>
        </div>

        <div class="text-caption text-grey-6 q-mt-xs text-center">
          <q-icon name="lock" size="12px" class="q-mr-xs" />
          Este comprobante nunca incluye costos ni ganancias internas.
        </div>

        <q-input
          v-model="optionalPhone"
          label="WhatsApp del cliente (Opcional)"
          placeholder="Déjalo vacío para elegir el contacto en WhatsApp"
          outlined
          dense
          clearable
          class="q-mt-md"
        >
          <template v-slot:prepend>
            <q-icon name="phone" />
          </template>
        </q-input>
      </q-card-section>

      <q-card-actions align="between" class="q-px-md q-pb-md q-gutter-y-xs">
        <div class="row q-gutter-xs">
          <q-btn
            flat
            dense
            no-caps
            color="primary"
            icon="content_copy"
            label="Copiar"
            @click="handleCopy"
          />
          <q-btn
            flat
            dense
            no-caps
            color="primary"
            icon="share"
            label="Compartir"
            @click="handleNativeShare"
          />
          <q-btn
            flat
            dense
            no-caps
            color="grey-8"
            icon="print"
            label="Imprimir"
            @click="handlePrint"
          />
        </div>

        <q-btn
          color="positive"
          icon="send"
          label="WhatsApp"
          no-caps
          unelevated
          @click="handleWhatsApp"
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { useQuasar } from 'quasar';
import type { Sale } from 'src/types/models';
import { useSettings } from 'src/composables/useSettings';
import { formatCurrency, formatDate } from 'src/utils/formatters';
import {
  copyReceiptToClipboard,
  openWhatsAppReceipt,
  printReceiptTicket,
  shareReceiptNative,
} from 'src/utils/receiptService';

const props = defineProps<{
  modelValue: boolean;
  sale: Sale | null;
}>();

const emit = defineEmits<(e: 'update:modelValue', value: boolean) => void>();

const $q = useQuasar();
const { settings } = useSettings();
const optionalPhone = ref('');

watch(
  () => props.sale,
  (newSale) => {
    optionalPhone.value = newSale?.customerPhone || '';
  },
  { immediate: true },
);

function handleWhatsApp() {
  if (!props.sale) return;
  openWhatsAppReceipt(props.sale, optionalPhone.value);
}

async function handleCopy() {
  if (!props.sale) return;
  await copyReceiptToClipboard(props.sale);
}

async function handleNativeShare() {
  if (!props.sale) return;
  await shareReceiptNative(props.sale);
}

function handlePrint() {
  if (!props.sale) return;
  printReceiptTicket(props.sale);
}
</script>
