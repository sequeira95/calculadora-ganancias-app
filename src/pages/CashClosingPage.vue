<template>
  <q-page class="q-pa-md">
    <div class="row items-center justify-between q-mb-md q-gutter-y-sm">
      <div>
        <div class="text-h5 text-weight-bold">{{ $t('cashClosing.title') }}</div>
        <div class="text-caption text-grey-6">{{ $t('cashClosing.subtitle') }}</div>
      </div>
      <q-btn
        outline
        color="positive"
        icon="download"
        :label="$t('cashClosing.exportHistory')"
        no-caps
        :disable="closingsHistory.length === 0"
        @click="exportClosings"
      />
    </div>

    <!-- Selector de Fecha y Base Inicial -->
    <q-card flat bordered class="q-mb-md">
      <q-card-section class="q-pa-md">
        <div class="row q-col-gutter-md items-center">
          <div class="col-12 col-sm-5">
            <DatePicker v-model="selectedDate" :label="$t('cashClosing.dateLabel')" dense />
          </div>
          <div class="col-12 col-sm-7">
            <NumericInput
              v-model="openingCash"
              :label="$t('cashClosing.openingCash')"
              format="currency"
            />
          </div>
        </div>
      </q-card-section>
    </q-card>

    <!-- KPIs del Día -->
    <div class="row q-col-gutter-md q-mb-md">
      <div class="col-6 col-md-3">
        <q-card flat bordered class="full-height">
          <q-card-section>
            <div class="text-caption text-weight-bold text-grey-6">
              {{ $t('cashClosing.totalSales') }}
            </div>
            <div class="text-h5 text-weight-bold text-primary q-mt-xs tabular-nums">
              {{ formatCurrency(summary.totalSales) }}
            </div>
            <div class="text-caption text-grey-6">{{ summary.invoiceCount }} facturas</div>
          </q-card-section>
        </q-card>
      </div>

      <div class="col-6 col-md-3">
        <q-card flat bordered class="full-height">
          <q-card-section>
            <div class="text-caption text-weight-bold text-grey-6">
              {{ $t('cashClosing.totalCollected') }}
            </div>
            <div class="text-h5 text-weight-bold text-positive q-mt-xs tabular-nums">
              {{ formatCurrency(summary.totalCollected) }}
            </div>
          </q-card-section>
        </q-card>
      </div>

      <div class="col-6 col-md-3">
        <q-card flat bordered class="full-height">
          <q-card-section>
            <div class="text-caption text-weight-bold text-grey-6">
              {{ $t('cashClosing.pendingCredit') }}
            </div>
            <div class="text-h5 text-weight-bold text-warning q-mt-xs tabular-nums">
              {{ formatCurrency(summary.totalPendingCredit) }}
            </div>
          </q-card-section>
        </q-card>
      </div>

      <div class="col-6 col-md-3">
        <q-card flat bordered class="full-height">
          <q-card-section>
            <div class="text-caption text-weight-bold text-grey-6">
              {{ $t('cashClosing.totalExpenses') }}
            </div>
            <div class="text-h5 text-weight-bold text-negative q-mt-xs tabular-nums">
              {{ formatCurrency(summary.totalExpenses) }}
            </div>
          </q-card-section>
        </q-card>
      </div>
    </div>

    <!-- Desglose por Método y Conteo Físico -->
    <div class="row q-col-gutter-md q-mb-md">
      <div class="col-12 col-md-6">
        <q-card flat bordered class="full-height">
          <q-card-section class="q-pb-sm">
            <div class="text-subtitle1 text-weight-bold">
              {{ $t('cashClosing.byMethodTitle') }}
            </div>
          </q-card-section>

          <q-card-section
            v-if="Object.keys(summary.byMethod).length === 0"
            class="text-center text-grey q-py-lg"
          >
            {{ $t('cashClosing.noPaymentsYet') }}
          </q-card-section>

          <q-list v-else separator>
            <q-item v-for="(amount, method) in summary.byMethod" :key="method">
              <q-item-section avatar>
                <div class="soft-icon-box kpi-pill--primary" style="width: 32px; height: 32px">
                  <q-icon name="payments" size="18px" />
                </div>
              </q-item-section>
              <q-item-section>
                <q-item-label class="text-weight-medium">{{ method }}</q-item-label>
              </q-item-section>
              <q-item-section side>
                <span class="text-subtitle1 text-weight-bold tabular-nums">
                  {{ formatCurrency(amount) }}
                </span>
              </q-item-section>
            </q-item>
          </q-list>
        </q-card>
      </div>

      <div class="col-12 col-md-6">
        <q-card flat bordered class="full-height">
          <q-card-section class="q-pb-sm">
            <div class="text-subtitle1 text-weight-bold">
              {{ $t('cashClosing.physicalCountTitle') }}
            </div>
          </q-card-section>

          <q-card-section class="q-gutter-sm">
            <div
              class="q-pa-sm rounded-borders"
              :class="$q.dark.isActive ? 'bg-grey-9' : 'bg-grey-2'"
            >
              <div class="row justify-between items-center">
                <span class="text-body2">{{ $t('cashClosing.expectedCash') }}:</span>
                <strong class="text-h6 text-primary tabular-nums">
                  {{ formatCurrency(summary.cashInDrawerExpected) }}
                </strong>
              </div>
              <div class="text-caption text-grey-6 q-mt-xs">
                {{
                  $t('cashClosing.expectedFormula', {
                    opening: formatCurrency(openingCash),
                    cash: formatCurrency(summary.cashCollected),
                    expenses: formatCurrency(summary.totalExpenses),
                  })
                }}
              </div>
            </div>

            <NumericInput
              v-model="cashCounted"
              :label="$t('cashClosing.countedCash')"
              format="currency"
            />

            <div class="row justify-between items-center q-py-xs">
              <span class="text-subtitle2">{{ $t('cashClosing.difference') }}:</span>
              <span
                class="kpi-pill tabular-nums"
                :class="
                  Math.abs(cashDifference) < 0.01
                    ? 'kpi-pill--positive'
                    : cashDifference > 0
                      ? 'kpi-pill--info'
                      : 'kpi-pill--negative'
                "
              >
                <strong class="q-mr-xs">
                  {{ cashDifference > 0 ? '+' : '' }}{{ formatCurrency(cashDifference) }}
                </strong>
                <span>
                  {{
                    Math.abs(cashDifference) < 0.01
                      ? $t('cashClosing.exactMatch')
                      : cashDifference > 0
                        ? $t('cashClosing.surplus')
                        : $t('cashClosing.shortage')
                  }}
                </span>
              </span>
            </div>

            <q-input
              v-model="closingNotes"
              :label="$t('cashClosing.notesLabel')"
              outlined
              dense
            />

            <q-btn
              color="primary"
              icon="lock"
              :label="$t('cashClosing.saveClosing')"
              no-caps
              class="full-width"
              @click="saveClosing"
            />
          </q-card-section>
        </q-card>
      </div>
    </div>

    <!-- Historial de Cierres -->
    <q-card flat bordered>
      <q-card-section class="q-pb-sm">
        <div class="text-subtitle1 text-weight-bold">{{ $t('cashClosing.historyTitle') }}</div>
      </q-card-section>

      <q-card-section v-if="closingsHistory.length === 0" class="text-center text-grey q-py-lg">
        {{ $t('cashClosing.noHistory') }}
      </q-card-section>

      <q-list v-else separator>
        <q-item v-for="closing in closingsHistory" :key="closing.id ?? closing.closedAt">
          <q-item-section>
            <q-item-label class="text-weight-bold">
              {{ formatDate(closing.date, 'DD/MM/YYYY') }}
              <span class="text-caption text-grey-6 q-ml-xs">
                ({{ formatDate(closing.closedAt, 'HH:mm') }})
              </span>
            </q-item-label>
            <q-item-label caption>
              {{ $t('cashClosing.totalCollected') }}: {{ formatCurrency(closing.totalCollected) }}
              · {{ $t('cashClosing.totalExpenses') }}: {{ formatCurrency(closing.totalExpenses) }}
              · {{ $t('cashClosing.countedCash') }}: {{ formatCurrency(closing.cashCounted) }}
            </q-item-label>
            <q-item-label v-if="closing.notes" caption class="text-italic">
              {{ closing.notes }}
            </q-item-label>
          </q-item-section>
          <q-item-section side>
            <span
              class="kpi-pill tabular-nums"
              :class="
                Math.abs(closing.difference) < 0.01
                  ? 'kpi-pill--positive'
                  : closing.difference > 0
                    ? 'kpi-pill--info'
                    : 'kpi-pill--negative'
              "
            >
              {{ closing.difference > 0 ? '+' : '' }}{{ formatCurrency(closing.difference) }}
            </span>
          </q-item-section>
          <q-item-section side>
            <q-btn
              flat
              round
              dense
              size="sm"
              color="negative"
              icon="delete"
              @click="deleteClosing(closing.id)"
            />
          </q-item-section>
        </q-item>
      </q-list>
    </q-card>
  </q-page>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { useQuasar } from 'quasar';
import { db } from 'src/utils/db';
import type { CashClosing, Sale, Transaction } from 'src/types/models';
import DatePicker from 'src/components/DatePicker.vue';
import NumericInput from 'src/components/NumericInput.vue';
import {
  buildCashClosingRecord,
  computeDailyCashSummary,
} from 'src/utils/cashRegisterService';
import { roundMoney } from 'src/utils/calculations';
import { formatCurrency, formatDate } from 'src/utils/formatters';
import { exportToExcel } from 'src/utils/excelExporter';
import { showErrorNotification, showSuccessNotification } from 'src/utils/notifications';

const $q = useQuasar();

const selectedDate = ref<number>(Date.now());
const openingCash = ref<number>(0);
const cashCounted = ref<number>(0);
const closingNotes = ref<string>('');

const sales = ref<Sale[]>([]);
const transactions = ref<Transaction[]>([]);
const closingsHistory = ref<CashClosing[]>([]);

async function loadData() {
  const [allSales, allTxs, allClosings] = await Promise.all([
    db.sales.toArray(),
    db.transactions.toArray(),
    db.cashClosings.orderBy('closedAt').reverse().toArray(),
  ]);
  sales.value = allSales;
  transactions.value = allTxs;
  closingsHistory.value = allClosings;
}

onMounted(() => {
  void loadData();
});

const summary = computed(() =>
  computeDailyCashSummary(
    sales.value,
    transactions.value,
    selectedDate.value || Date.now(),
    openingCash.value,
  ),
);

const cashDifference = computed(() =>
  roundMoney(cashCounted.value - summary.value.cashInDrawerExpected),
);

async function saveClosing() {
  try {
    const record = buildCashClosingRecord({
      date: selectedDate.value || Date.now(),
      openingCash: openingCash.value,
      cashCounted: cashCounted.value,
      summary: summary.value,
      notes: closingNotes.value,
    });
    await db.cashClosings.add(record);
    showSuccessNotification('Cierre de caja guardado con éxito.');
    closingNotes.value = '';
    await loadData();
  } catch {
    showErrorNotification('Error al guardar el cierre de caja.');
  }
}

async function deleteClosing(id?: number) {
  if (typeof id !== 'number') return;
  await db.cashClosings.delete(id);
  showSuccessNotification('Registro de cierre eliminado.');
  await loadData();
}

async function exportClosings() {
  const data = closingsHistory.value.map((c) => ({
    Fecha: formatDate(c.date, 'DD/MM/YYYY'),
    'Hora Cierre': formatDate(c.closedAt, 'HH:mm'),
    'Base Inicial': c.openingCash,
    'Facturado': c.totalSales,
    'Total Cobrado': c.totalCollected,
    'Por Cobrar': c.totalPendingCredit,
    'Gastos': c.totalExpenses,
    'Efectivo Esperado': c.cashInDrawerExpected,
    'Efectivo Contado': c.cashCounted,
    'Diferencia': c.difference,
    'Notas': c.notes || '',
  }));
  await exportToExcel({
    data,
    fileName: 'Cierres_de_Caja',
    worksheetName: 'Cierres',
  });
}
</script>
