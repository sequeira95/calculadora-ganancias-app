<template>
  <q-page class="q-pa-md">
    <!-- Encabezado y Selector de Período -->
    <div class="row items-center justify-between q-mb-md q-gutter-y-sm">
      <div>
        <div class="text-h5 text-weight-bold">
          {{ settings.businessName || $t('app.defaultTitle') }}
        </div>
        <div class="text-caption text-grey-6">
          {{ $t('dashboard.subtitle') }}
        </div>
      </div>

      <div class="row items-center q-gutter-sm">
        <div
          class="row items-center no-wrap q-pa-xs"
          :class="$q.dark.isActive ? 'bg-grey-9' : 'bg-grey-2'"
          style="border-radius: 12px; border: 1px solid var(--app-border); gap: 3px"
        >
          <q-btn
            v-for="opt in periodOptions"
            :key="opt.value"
            flat
            dense
            no-caps
            :label="opt.label"
            class="q-px-sm text-caption text-weight-medium"
            :class="
              selectedPeriod === opt.value
                ? $q.dark.isActive
                  ? 'bg-primary text-white'
                  : 'bg-white text-primary shadow-1'
                : 'text-grey-7'
            "
            style="border-radius: 9px; min-height: 28px; transition: all 0.15s ease"
            @click="selectedPeriod = opt.value"
          />
        </div>
        <q-btn
          flat
          round
          dense
          :icon="hideSensitiveNumbers ? 'visibility_off' : 'visibility'"
          @click="hideSensitiveNumbers = !hideSensitiveNumbers"
        >
          <q-tooltip>
            {{ hideSensitiveNumbers ? $t('dashboard.showAmounts') : $t('dashboard.hideAmounts') }}
          </q-tooltip>
        </q-btn>
      </div>
    </div>

    <!-- Accesos Rápidos estilo SaaS -->
    <div class="row q-col-gutter-sm q-mb-md">
      <div class="col-6 col-sm-3">
        <q-card
          flat
          bordered
          clickable
          v-ripple
          class="cursor-pointer"
          @click="$router.push('/pos')"
        >
          <q-card-section class="row items-center no-wrap q-pa-sm q-gutter-x-sm">
            <div class="soft-icon-box kpi-pill--primary">
              <q-icon name="point_of_sale" size="20px" />
            </div>
            <div class="col">
              <div class="text-subtitle2 text-weight-bold ellipsis">{{ $t('nav.pos') }}</div>
              <div class="text-caption text-grey-6 ellipsis">{{ $t('dashboard.quickActions.posSub') }}</div>
            </div>
          </q-card-section>
        </q-card>
      </div>

      <div class="col-6 col-sm-3">
        <q-card
          flat
          bordered
          clickable
          v-ripple
          class="cursor-pointer"
          @click="$router.push('/')"
        >
          <q-card-section class="row items-center no-wrap q-pa-sm q-gutter-x-sm">
            <div class="soft-icon-box kpi-pill--accent">
              <q-icon name="inventory_2" size="20px" />
            </div>
            <div class="col">
              <div class="text-subtitle2 text-weight-bold ellipsis">{{ $t('nav.inventory') }}</div>
              <div class="text-caption text-grey-6 ellipsis">{{ $t('dashboard.quickActions.invSub') }}</div>
            </div>
          </q-card-section>
        </q-card>
      </div>

      <div class="col-6 col-sm-3">
        <q-card
          flat
          bordered
          clickable
          v-ripple
          class="cursor-pointer"
          @click="$router.push('/expenses')"
        >
          <q-card-section class="row items-center no-wrap q-pa-sm q-gutter-x-sm">
            <div class="soft-icon-box kpi-pill--negative">
              <q-icon name="receipt_long" size="20px" />
            </div>
            <div class="col">
              <div class="text-subtitle2 text-weight-bold ellipsis">{{ $t('nav.expenses') }}</div>
              <div class="text-caption text-grey-6 ellipsis">{{ $t('dashboard.quickActions.expSub') }}</div>
            </div>
          </q-card-section>
        </q-card>
      </div>

      <div class="col-6 col-sm-3">
        <q-card
          flat
          bordered
          clickable
          v-ripple
          class="cursor-pointer"
          @click="$router.push('/sales-history')"
        >
          <q-card-section class="row items-center no-wrap q-pa-sm q-gutter-x-sm">
            <div class="soft-icon-box kpi-pill--info">
              <q-icon name="receipt" size="20px" />
            </div>
            <div class="col">
              <div class="text-subtitle2 text-weight-bold ellipsis">{{ $t('nav.invoicesShort') }}</div>
              <div class="text-caption text-grey-6 ellipsis">{{ $t('dashboard.quickActions.invHistorySub') }}</div>
            </div>
          </q-card-section>
        </q-card>
      </div>
    </div>

    <!-- Tarjetas KPI -->
    <div class="row q-col-gutter-md q-mb-md">
      <div class="col-12 col-sm-6 col-md-3">
        <q-card flat bordered class="full-height">
          <q-card-section>
            <div class="row items-center justify-between">
              <span class="text-caption text-weight-bold text-grey-6">{{ $t('dashboard.kpi.netBalance') }}</span>
              <div class="soft-icon-box kpi-pill--positive" style="width: 32px; height: 32px">
                <q-icon name="account_balance_wallet" size="18px" />
              </div>
            </div>
            <div
              class="text-h5 text-weight-bold q-mt-sm tabular-nums"
              :class="summary.netBalance >= 0 ? 'text-positive' : 'text-negative'"
            >
              {{ maskOrFormat(summary.netBalance) }}
            </div>
            <div class="text-caption text-grey-6 q-mt-xs">
              {{ $t('dashboard.kpi.grossProfitHint', { gross: maskOrFormat(summary.standardGrossProfit) }) }}
            </div>
          </q-card-section>
        </q-card>
      </div>

      <div class="col-12 col-sm-6 col-md-3">
        <q-card flat bordered class="full-height">
          <q-card-section>
            <div class="row items-center justify-between">
              <span class="text-caption text-weight-bold text-grey-6">{{ $t('dashboard.kpi.standardSales') }}</span>
              <div class="soft-icon-box kpi-pill--primary" style="width: 32px; height: 32px">
                <q-icon name="shopping_cart" size="18px" />
              </div>
            </div>
            <div class="text-h5 text-weight-bold q-mt-sm text-primary tabular-nums">
              {{ formatCurrency(summary.standardSales) }}
            </div>
            <div class="text-caption text-grey-6 q-mt-xs">
              {{ $t('dashboard.kpi.itemsMargin', { count: summary.saleItemCount, margin: profitMarginPercent }) }}
            </div>
          </q-card-section>
        </q-card>
      </div>

      <div class="col-12 col-sm-6 col-md-3">
        <q-card flat bordered class="full-height">
          <q-card-section>
            <div class="row items-center justify-between">
              <span class="text-caption text-weight-bold text-grey-6">{{ $t('dashboard.kpi.periodExpenses') }}</span>
              <div class="soft-icon-box kpi-pill--negative" style="width: 32px; height: 32px">
                <q-icon name="trending_down" size="18px" />
              </div>
            </div>
            <div class="text-h5 text-weight-bold q-mt-sm text-negative tabular-nums">
              {{ formatCurrency(summary.totalExpenses) }}
            </div>
            <div class="text-caption text-grey-6 q-mt-xs">
              {{ $t('dashboard.kpi.expenseCount', { count: summary.expenseItemCount }) }}
            </div>
          </q-card-section>
        </q-card>
      </div>

      <div class="col-12 col-sm-6 col-md-3">
        <q-card flat bordered class="full-height">
          <q-card-section>
            <div class="row items-center justify-between">
              <span class="text-caption text-weight-bold text-grey-6">
                {{ separateAccountingLabel.toUpperCase() }}
              </span>
              <div class="soft-icon-box kpi-pill--accent" style="width: 32px; height: 32px">
                <q-icon name="star" size="18px" />
              </div>
            </div>
            <div class="text-h5 text-weight-bold q-mt-sm text-accent tabular-nums">
              {{ maskOrFormat(summary.customProfit) }}
            </div>
            <div class="text-caption text-grey-6 q-mt-xs">
              {{ $t('dashboard.kpi.separateItems', { count: summary.customItemCount }) }}
            </div>
          </q-card-section>
        </q-card>
      </div>
    </div>

    <!-- Gráficos y Ranking -->
    <div class="row q-col-gutter-md">
      <!-- Gráfico de 7 días con líneas guía -->
      <div class="col-12 col-md-7">
        <q-card flat bordered class="full-height">
          <q-card-section class="row items-center justify-between q-pb-sm">
            <div>
              <div class="text-subtitle1 text-weight-bold">{{ $t('dashboard.chart.title') }}</div>
              <div class="text-caption text-grey-6">{{ $t('dashboard.chart.subtitle') }}</div>
            </div>
            <div class="row q-gutter-xs">
              <span class="kpi-pill kpi-pill--primary" style="padding: 3px 9px; font-size: 0.72rem">
                {{ $t('dashboard.chart.sales') }}
              </span>
              <span class="kpi-pill kpi-pill--positive" style="padding: 3px 9px; font-size: 0.72rem">
                {{ $t('dashboard.chart.profit') }}
              </span>
              <span class="kpi-pill kpi-pill--negative" style="padding: 3px 9px; font-size: 0.72rem">
                {{ $t('dashboard.chart.expenses') }}
              </span>
            </div>
          </q-card-section>

          <q-card-section v-if="allZeroChart" class="text-center text-grey q-py-xl">
            <q-icon name="bar_chart" size="48px" class="q-mb-sm" />
            <div>{{ $t('dashboard.chart.empty') }}</div>
          </q-card-section>

          <q-card-section v-else class="q-pt-sm">
            <div class="relative-position" style="height: 220px">
              <!-- Líneas guía horizontales -->
              <div
                class="column justify-between absolute-full pointer-events-none q-pb-lg"
                style="z-index: 0"
              >
                <div class="row items-center">
                  <span class="text-caption text-grey-6 q-pr-xs tabular-nums" style="font-size: 0.68rem">
                    {{ formatCurrency(maxChartValue) }}
                  </span>
                  <div class="col" style="border-top: 1px dashed rgba(128, 128, 128, 0.22)" />
                </div>
                <div style="border-top: 1px dashed rgba(128, 128, 128, 0.16)" />
                <div style="border-top: 1px dashed rgba(128, 128, 128, 0.16)" />
                <div style="border-top: 1px solid rgba(128, 128, 128, 0.25)" />
              </div>

              <!-- Barras -->
              <div class="row items-end justify-around full-height relative-position" style="z-index: 1">
                <div
                  v-for="point in dailySeries"
                  :key="point.dateKey"
                  class="column items-center col full-height"
                >
                  <div
                    class="row items-end justify-center q-gutter-x-xs col"
                    style="width: 100%; max-width: 58px; padding-top: 14px"
                  >
                    <div
                      class="bg-primary"
                      style="border-radius: 4px 4px 0 0"
                      :style="{
                        width: '10px',
                        height: `${barHeightPercent(point.sales)}%`,
                        minHeight: point.sales > 0 ? '4px' : '2px',
                        opacity: point.sales > 0 ? 1 : 0.12,
                      }"
                    >
                      <q-tooltip>
                        {{ point.label }} · Ventas: {{ formatCurrency(point.sales) }}
                      </q-tooltip>
                    </div>
                    <div
                      class="bg-positive"
                      style="border-radius: 4px 4px 0 0"
                      :style="{
                        width: '10px',
                        height: `${barHeightPercent(point.profit)}%`,
                        minHeight: point.profit > 0 ? '4px' : '2px',
                        opacity: point.profit > 0 ? 1 : 0.12,
                      }"
                    >
                      <q-tooltip>
                        {{ point.label }} · Ganancia: {{ maskOrFormat(point.profit) }}
                      </q-tooltip>
                    </div>
                    <div
                      class="bg-negative"
                      style="border-radius: 4px 4px 0 0"
                      :style="{
                        width: '10px',
                        height: `${barHeightPercent(point.expenses)}%`,
                        minHeight: point.expenses > 0 ? '4px' : '2px',
                        opacity: point.expenses > 0 ? 1 : 0.12,
                      }"
                    >
                      <q-tooltip>
                        {{ point.label }} · Gastos: {{ formatCurrency(point.expenses) }}
                      </q-tooltip>
                    </div>
                  </div>
                  <div class="text-caption text-grey-6 q-mt-xs">{{ point.label }}</div>
                </div>
              </div>
            </div>
          </q-card-section>
        </q-card>
      </div>

      <!-- Top 5 Productos Más Rentables -->
      <div class="col-12 col-md-5">
        <q-card flat bordered class="full-height">
          <q-card-section class="q-pb-sm">
            <div class="text-subtitle1 text-weight-bold">{{ $t('dashboard.topProducts.title') }}</div>
            <div class="text-caption text-grey-6">{{ $t('dashboard.topProducts.subtitle') }}</div>
          </q-card-section>

          <q-card-section v-if="topProducts.length === 0" class="text-center text-grey q-py-xl">
            <q-icon name="emoji_events" size="48px" class="q-mb-sm" />
            <div>{{ $t('dashboard.topProducts.empty') }}</div>
          </q-card-section>

          <q-list v-else separator>
            <q-item v-for="(prod, idx) in topProducts" :key="prod.name">
              <q-item-section avatar>
                <div
                  class="soft-icon-box text-weight-bold"
                  :class="idx === 0 ? 'kpi-pill--warning' : 'kpi-pill--primary'"
                  style="width: 30px; height: 30px; font-size: 0.8rem"
                >
                  {{ idx + 1 }}
                </div>
              </q-item-section>
              <q-item-section>
                <q-item-label class="row items-center justify-between">
                  <span class="text-weight-medium">{{ prod.name }}</span>
                  <span class="text-weight-bold text-positive tabular-nums">
                    {{ maskOrFormat(prod.totalProfit) }}
                  </span>
                </q-item-label>
                <q-item-label caption class="row justify-between q-mb-xs">
                  <span>{{ $t('dashboard.topProducts.unitsSold', { count: prod.quantitySold }) }}</span>
                  <span>{{ $t('dashboard.topProducts.profitShare', { pct: prod.profitSharePercent }) }}</span>
                </q-item-label>
                <q-linear-progress
                  :value="prod.profitSharePercent / 100"
                  color="positive"
                  rounded
                  size="6px"
                />
              </q-item-section>
            </q-item>
          </q-list>
        </q-card>
      </div>

      <!-- Alerta de Stock Bajo (solo si trackInventoryStock está activo) -->
      <div v-if="settings.trackInventoryStock && lowStockList.length > 0" class="col-12">
        <q-card flat bordered>
          <q-card-section class="row items-center justify-between q-pb-xs">
            <div class="row items-center">
              <q-icon name="warning" color="warning" size="sm" class="q-mr-sm" />
              <div class="text-subtitle1 text-weight-bold">
                Productos con Stock Bajo (≤ {{ settings.lowStockThreshold }} unidades)
              </div>
            </div>
            <q-btn flat dense no-caps color="primary" label="Ir a Inventario" to="/" />
          </q-card-section>
          <q-card-section class="row q-gutter-sm">
            <span
              v-for="item in lowStockList"
              :key="item.id"
              class="kpi-pill"
              :class="item.cantidadInventario <= 0 ? 'kpi-pill--negative' : 'kpi-pill--warning'"
            >
              <q-icon name="inventory_2" size="14px" />
              {{ item.nombre }}: <strong>{{ item.cantidadInventario }}</strong>
            </span>
          </q-card-section>
        </q-card>
      </div>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { useQuasar } from 'quasar';
import { useI18n } from 'vue-i18n';
import { db } from 'src/utils/db';
import type { Product, Transaction } from 'src/types/models';
import { useSettings } from 'src/composables/useSettings';
import { getStartOfDay, isWithinDateRange, summarizeTransactions } from 'src/utils/calculations';
import {
  buildPaddedDailySeries,
  computeTopProducts,
  getLowStockProducts,
} from 'src/utils/analytics';
import { formatCurrency } from 'src/utils/formatters';

const $q = useQuasar();
const { t } = useI18n();
const { settings, separateAccountingLabel } = useSettings();

const allTransactions = ref<Transaction[]>([]);
const allProducts = ref<Product[]>([]);
const selectedPeriod = ref<'today' | '7d' | 'month' | 'all'>('month');
const periodOptions = computed<{ label: string; value: 'today' | '7d' | 'month' | 'all' }[]>(() => [
  { label: t('dashboard.periods.today'), value: 'today' },
  { label: t('dashboard.periods.week'), value: '7d' },
  { label: t('dashboard.periods.month'), value: 'month' },
  { label: t('dashboard.periods.all'), value: 'all' },
]);
const hideSensitiveNumbers = ref(false);

onMounted(async () => {
  const [txs, prods] = await Promise.all([
    db.transactions.orderBy('date').reverse().toArray(),
    db.products.toArray(),
  ]);
  allTransactions.value = txs;
  allProducts.value = prods;
});

const periodRange = computed<{ from: number | null; to: number | null }>(() => {
  const now = Date.now();
  if (selectedPeriod.value === 'today') {
    return { from: getStartOfDay(now), to: now };
  }
  if (selectedPeriod.value === '7d') {
    return { from: getStartOfDay(now - 6 * 86400000), to: now };
  }
  if (selectedPeriod.value === 'month') {
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);
    return { from: startOfMonth.getTime(), to: now };
  }
  return { from: null, to: null };
});

const filteredTransactions = computed(() =>
  allTransactions.value.filter((tx) =>
    isWithinDateRange(tx.date, periodRange.value.from, periodRange.value.to),
  ),
);

const summary = computed(() => summarizeTransactions(filteredTransactions.value));

const profitMarginPercent = computed(() => {
  if (summary.value.standardSales <= 0) return '0.0';
  return ((summary.value.standardGrossProfit / summary.value.standardSales) * 100).toFixed(1);
});

const dailySeries = computed(() => buildPaddedDailySeries(filteredTransactions.value, 7));

const allZeroChart = computed(() =>
  dailySeries.value.every((pt) => pt.sales === 0 && pt.profit === 0 && pt.expenses === 0),
);

const maxChartValue = computed(() => {
  let max = 1;
  for (const pt of dailySeries.value) {
    max = Math.max(max, pt.sales, pt.profit, pt.expenses);
  }
  return max;
});

function barHeightPercent(value: number): number {
  if (value <= 0) return 0;
  return Math.max(4, Math.min(100, Math.round((value / maxChartValue.value) * 100)));
}

const topProducts = computed(() => computeTopProducts(filteredTransactions.value, 5));

const lowStockList = computed(() =>
  getLowStockProducts(allProducts.value, settings.value.lowStockThreshold),
);

function maskOrFormat(val: number): string {
  if (hideSensitiveNumbers.value) return '••••••';
  return formatCurrency(val);
}
</script>
