<template>
  <q-page class="q-pa-md">
    <div class="row q-col-gutter-md">
      <!-- 1. PERFIL DEL NEGOCIO, IDIOMA Y MONEDA -->
      <div class="col-12 col-md-6">
        <q-card flat bordered>
          <q-card-section class="row items-center q-pb-none">
            <q-icon name="storefront" color="primary" size="sm" class="q-mr-sm" />
            <div class="text-h6">{{ $t('settings.profileTitle') }}</div>
          </q-card-section>

          <q-card-section class="q-gutter-md">
            <div class="row q-col-gutter-sm">
              <div class="col-12 col-sm-8">
                <q-input
                  v-model="settings.businessName"
                  :label="$t('settings.businessName')"
                  outlined
                  dense
                  :hint="$t('settings.businessNameHint')"
                  @update:model-value="(val) => saveSettings({ businessName: String(val || '') })"
                />
              </div>
              <div class="col-12 col-sm-4">
                <q-select
                  :model-value="settings.language"
                  :options="[
                    { label: 'Español', value: 'es' },
                    { label: 'English', value: 'en' },
                  ]"
                  :label="$t('language.label')"
                  outlined
                  dense
                  emit-value
                  map-options
                  @update:model-value="(val) => setLanguage(val === 'en' ? 'en' : 'es')"
                />
              </div>
            </div>

            <div class="row q-col-gutter-sm">
              <div class="col-12 col-sm-6">
                <q-select
                  v-model="settings.locale"
                  :options="localeOptions"
                  label="Formato Numérico Regional"
                  outlined
                  dense
                  emit-value
                  map-options
                  @update:model-value="(val) => saveSettings({ locale: String(val) })"
                />
              </div>
              <div class="col-12 col-sm-6">
                <q-toggle
                  v-model="settings.showCurrencySymbol"
                  label="Mostrar símbolo de moneda"
                  color="primary"
                  @update:model-value="(val) => saveSettings({ showCurrencySymbol: Boolean(val) })"
                />
              </div>
            </div>

            <div v-if="settings.showCurrencySymbol" class="row q-col-gutter-sm">
              <div class="col-6">
                <q-select
                  v-model="settings.currencySymbol"
                  :options="currencySymbolOptions"
                  label="Símbolo"
                  outlined
                  dense
                  use-input
                  new-value-mode="add-unique"
                  @update:model-value="(val) => saveSettings({ currencySymbol: String(val || '$') })"
                />
              </div>
              <div class="col-6">
                <q-select
                  v-model="settings.currencyPosition"
                  :options="[
                    { label: 'Antes ($ 100,00)', value: 'prefix' },
                    { label: 'Después (100,00 Bs)', value: 'suffix' },
                  ]"
                  label="Posición"
                  outlined
                  dense
                  emit-value
                  map-options
                  @update:model-value="
                    (val) =>
                      saveSettings({ currencyPosition: val === 'suffix' ? 'suffix' : 'prefix' })
                  "
                />
              </div>
            </div>

            <q-banner dense rounded :class="$q.dark.isActive ? 'bg-grey-9' : 'bg-grey-2'">
              <div class="row items-center justify-between">
                <span class="text-caption">Vista previa de formato:</span>
                <span class="text-subtitle1 text-weight-bold text-primary">
                  {{ formatCurrency(1250.5) }}
                </span>
              </div>
            </q-banner>

            <q-separator />

            <div class="row items-center justify-between">
              <div class="col">
                <div class="text-subtitle2">Comprobantes opcionales para clientes</div>
                <div class="text-caption text-grey">
                  Mantén esto desactivado si usas la app solo para control interno. Si lo activas,
                  podrás compartir recibos por WhatsApp o imprimirlos (sin mostrar costos ni
                  ganancias).
                </div>
              </div>
              <q-toggle
                v-model="settings.enableReceipts"
                color="primary"
                @update:model-value="(val) => saveSettings({ enableReceipts: Boolean(val) })"
              />
            </div>

            <q-input
              v-if="settings.enableReceipts"
              v-model="settings.receiptFooterNote"
              label="Mensaje al pie del comprobante (Opcional)"
              outlined
              dense
              @update:model-value="
                (val) => saveSettings({ receiptFooterNote: String(val || '') })
              "
            />

            <q-separator />

            <div class="row items-center justify-between">
              <div class="col">
                <div class="text-subtitle2">Soporte Multimoneda y Tasa de Cambio (Opcional)</div>
                <div class="text-caption text-grey">
                  Muestra el equivalente automático en una moneda secundaria (ej. USD → Bs / COP)
                  y permite ajustar la tasa desde la barra superior.
                </div>
              </div>
              <q-toggle
                v-model="settings.enableMultiCurrency"
                color="primary"
                @update:model-value="(val) => saveSettings({ enableMultiCurrency: Boolean(val) })"
              />
            </div>

            <div v-if="settings.enableMultiCurrency" class="row q-col-gutter-sm">
              <div class="col-6">
                <q-input
                  v-model="settings.secondaryCurrencySymbol"
                  label="Moneda Secundaria (Ej. Bs)"
                  outlined
                  dense
                  @update:model-value="
                    (val) => saveSettings({ secondaryCurrencySymbol: String(val || 'Bs') })
                  "
                />
              </div>
              <div class="col-6">
                <q-input
                  v-model.number="settings.exchangeRate"
                  type="number"
                  step="0.01"
                  min="0.0001"
                  label="Tasa de Cambio"
                  outlined
                  dense
                  @update:model-value="
                    (val) => saveSettings({ exchangeRate: Math.max(0.0001, Number(val) || 1) })
                  "
                />
              </div>
            </div>

            <q-separator />

            <div class="row items-center justify-between">
              <div class="col">
                <div class="text-subtitle2">
                  Métodos de Pago y Cuentas por Cobrar / Fiados (Opcional)
                </div>
                <div class="text-caption text-grey">
                  Permite registrar el método de pago (Efectivo, Pago Móvil, Divisas...) y llevar
                  control de ventas a crédito o abonos parciales.
                </div>
              </div>
              <q-toggle
                v-model="settings.enablePaymentTracking"
                color="secondary"
                @update:model-value="
                  (val) => saveSettings({ enablePaymentTracking: Boolean(val) })
                "
              />
            </div>
          </q-card-section>
        </q-card>
      </div>

      <!-- 2. INVENTARIO, STOCK Y CATEGORÍAS -->
      <div class="col-12 col-md-6">
        <q-card flat bordered>
          <q-card-section class="row items-center q-pb-none">
            <q-icon name="inventory_2" color="secondary" size="sm" class="q-mr-sm" />
            <div class="text-h6">Inventario y Categorías</div>
          </q-card-section>

          <q-card-section class="q-gutter-md">
            <div class="row items-center justify-between">
              <div class="col">
                <div class="text-subtitle2">Descontar stock automáticamente al vender</div>
                <div class="text-caption text-grey">
                  Si se desactiva, las ventas no restan unidades del inventario (modo clásico).
                </div>
              </div>
              <q-toggle
                v-model="settings.trackInventoryStock"
                color="secondary"
                @update:model-value="(val) => saveSettings({ trackInventoryStock: Boolean(val) })"
              />
            </div>

            <div v-if="settings.trackInventoryStock" class="row items-center q-col-gutter-sm">
              <div class="col-12 col-sm-6">
                <q-input
                  v-model.number="settings.lowStockThreshold"
                  type="number"
                  min="0"
                  label="Alerta de stock bajo (unidades)"
                  outlined
                  dense
                  @update:model-value="
                    (val) => saveSettings({ lowStockThreshold: Math.max(0, Number(val) || 0) })
                  "
                />
              </div>
            </div>

            <q-separator />

            <div class="text-subtitle2">Categorías / Líneas de Negocio</div>
            <div class="text-caption text-grey q-mb-xs">
              Las categorías con <strong>Balance separado</strong> se contabilizan aparte de la
              Ganancia Total estándar (igual que los productos personalizados).
            </div>

            <q-list bordered separator class="rounded-borders">
              <q-item v-for="cat in settings.categories" :key="cat.id" dense>
                <q-item-section>
                  <q-item-label class="text-weight-medium">{{ cat.name }}</q-item-label>
                  <q-item-label caption>
                    {{
                      cat.separateAccounting
                        ? 'Balance separado'
                        : 'Suma en Ganancia y Ventas principales'
                    }}
                    · {{ cat.allowZeroCost ? 'Permite costo 0' : 'Requiere costo > 0' }}
                  </q-item-label>
                </q-item-section>
                <q-item-section side>
                  <div class="row items-center q-gutter-xs">
                    <q-badge :color="cat.color" :label="cat.id" />
                    <q-btn
                      v-if="cat.id !== 'general' && cat.id !== 'custom'"
                      flat
                      round
                      dense
                      size="sm"
                      color="negative"
                      icon="delete"
                      @click="handleRemoveCategory(cat.id)"
                    />
                  </div>
                </q-item-section>
              </q-item>
            </q-list>

            <div class="row q-col-gutter-sm items-center">
              <div class="col-12">
                <q-input
                  v-model="newCategoryName"
                  label="Nueva categoría"
                  outlined
                  dense
                  placeholder="Ej. Costura, Bebidas, Servicios..."
                />
              </div>
              <div class="col-12 col-sm-4">
                <q-checkbox
                  v-model="newCategorySeparate"
                  label="Balance separado"
                  dense
                />
              </div>
              <div class="col-12 col-sm-5">
                <q-checkbox
                  v-model="newCategoryZeroCost"
                  label="Permitir costo 0"
                  dense
                />
              </div>
              <div class="col-12 col-sm-3 text-right">
                <q-btn
                  color="secondary"
                  icon="add"
                  label="Añadir"
                  dense
                  no-caps
                  class="full-width"
                  :disable="!newCategoryName.trim()"
                  @click="handleAddCategory"
                />
              </div>
            </div>
          </q-card-section>
        </q-card>
      </div>

      <!-- 3. RESPALDO EN 1 CLIC Y PLANTILLAS -->
      <div class="col-12 col-md-6">
        <q-card flat bordered>
          <q-card-section class="row items-center q-pb-none">
            <q-icon name="backup" color="positive" size="sm" class="q-mr-sm" />
            <div class="text-h6">Respaldo 1-Clic y Plantillas Excel</div>
          </q-card-section>

          <q-card-section class="q-gutter-md">
            <div class="text-caption text-grey">
              Guarda una copia completa de tu inventario, gastos, historial de transacciones,
              facturas y configuración en un solo archivo para no perder nunca tus datos.
            </div>

            <div class="row q-col-gutter-sm">
              <div class="col-12 col-sm-6">
                <q-btn
                  color="positive"
                  icon="download"
                  label="Crear Respaldo (.json)"
                  class="full-width"
                  no-caps
                  @click="handleExportBackup"
                />
              </div>
              <div class="col-12 col-sm-6">
                <q-btn
                  color="primary"
                  icon="restore"
                  label="Restaurar Respaldo"
                  class="full-width"
                  outline
                  no-caps
                  @click="triggerBackupInput"
                />
                <input
                  ref="backupFileInput"
                  type="file"
                  accept=".json"
                  class="hidden"
                  @change="handleBackupFileSelected"
                />
              </div>
            </div>

            <q-separator />

            <div class="text-subtitle2">Plantillas Oficiales de Excel</div>
            <div class="row q-col-gutter-sm">
              <div class="col-12 col-sm-6">
                <q-btn
                  flat
                  dense
                  no-caps
                  color="primary"
                  icon="description"
                  label="Plantilla de Productos (.xlsx)"
                  @click="downloadProductTemplateExcel"
                />
              </div>
              <div class="col-12 col-sm-6">
                <q-btn
                  flat
                  dense
                  no-caps
                  color="primary"
                  icon="description"
                  label="Plantilla de Gastos (.xlsx)"
                  @click="downloadExpenseTemplateExcel"
                />
              </div>
            </div>
          </q-card-section>
        </q-card>
      </div>

      <!-- 4. VERSIONES, ACTUALIZACIONES OTA Y AHORRO DE MEGAS -->
      <div class="col-12 col-md-6">
        <q-card flat bordered>
          <q-card-section class="row items-center justify-between q-pb-none">
            <div class="row items-center">
              <q-icon name="system_update" color="accent" size="sm" class="q-mr-sm" />
              <div class="text-h6">Versiones, OTA y Ahorro de Datos</div>
            </div>
            <q-badge color="accent" :label="`v${effectiveVersion}`" />
          </q-card-section>

          <q-card-section class="q-gutter-md">
            <div class="row q-col-gutter-sm">
              <div class="col-12 col-sm-6">
                <q-select
                  v-model="settings.updateChannel"
                  :options="[
                    {
                      label: 'Mantener Versión Clásica (v1-classic)',
                      value: 'v1-classic',
                    },
                    {
                      label: 'Nuevas Funciones Comerciales (v2-stable)',
                      value: 'v2-stable',
                    },
                  ]"
                  label="Canal de Versión Preferido"
                  outlined
                  dense
                  emit-value
                  map-options
                  @update:model-value="
                    (val) =>
                      saveSettings({
                        updateChannel: val === 'v2-stable' ? 'v2-stable' : 'v1-classic',
                      })
                  "
                />
              </div>
              <div class="col-12 col-sm-6">
                <q-select
                  v-model="settings.uiMode"
                  :options="[
                    { label: 'Interfaz Clásica (v1)', value: 'classic-v1' },
                    { label: 'Interfaz Moderna (v2)', value: 'modern-v2' },
                  ]"
                  label="Modo Visual"
                  outlined
                  dense
                  emit-value
                  map-options
                  @update:model-value="
                    (val) =>
                      saveSettings({
                        uiMode: val === 'modern-v2' ? 'modern-v2' : 'classic-v1',
                      })
                  "
                />
              </div>
            </div>

            <q-list dense>
              <q-item tag="label" v-ripple>
                <q-item-section>
                  <q-item-label>Actualizaciones simples automáticas</q-item-label>
                  <q-item-label caption>
                    Los parches pequeños se aplican solos en segundo plano sin descargar APK.
                  </q-item-label>
                </q-item-section>
                <q-item-section side>
                  <q-toggle
                    v-model="settings.autoSilentUpdates"
                    color="accent"
                    @update:model-value="
                      (val) => saveSettings({ autoSilentUpdates: Boolean(val) })
                    "
                  />
                </q-item-section>
              </q-item>

              <q-item tag="label" v-ripple>
                <q-item-section>
                  <q-item-label>Modo Ahorro de Megas (Bajo consumo)</q-item-label>
                  <q-item-label caption>
                    Limita consultas de red a 1 vez por día (menos de 1 KB) y prioriza caché local.
                  </q-item-label>
                </q-item-section>
                <q-item-section side>
                  <q-toggle
                    v-model="settings.dataSaverMode"
                    color="positive"
                    @update:model-value="(val) => saveSettings({ dataSaverMode: Boolean(val) })"
                  />
                </q-item-section>
              </q-item>

              <q-item tag="label" v-ripple>
                <q-item-section>
                  <q-item-label>Descargar actualizaciones grandes solo por Wi-Fi</q-item-label>
                  <q-item-label caption>
                    Protege el plan de datos móviles cuando hay nuevas versiones o respaldos en
                    nube.
                  </q-item-label>
                </q-item-section>
                <q-item-section side>
                  <q-toggle
                    v-model="settings.wifiOnlySync"
                    color="primary"
                    @update:model-value="(val) => saveSettings({ wifiOnlySync: Boolean(val) })"
                  />
                </q-item-section>
              </q-item>
            </q-list>

            <div class="row items-center justify-between">
              <div class="text-caption text-grey">
                <span v-if="updateState.lastCheckedAt">
                  Última verificación: {{ formatDate(updateState.lastCheckedAt, 'DD/MM/YYYY HH:mm') }}
                </span>
                <span v-else>Funcionando 100% offline (0 KB consumidos)</span>
              </div>
              <q-btn
                color="accent"
                icon="refresh"
                label="Buscar actualización"
                dense
                no-caps
                :loading="updateState.checking"
                @click="handleManualUpdateCheck"
              />
            </div>
          </q-card-section>
        </q-card>
      </div>
    </div>

    <!-- Diálogo para confirmar restauración de respaldo -->
    <q-dialog v-model="isRestoreDialogVisible">
      <q-card style="min-width: 340px">
        <q-card-section class="row items-center">
          <q-avatar icon="restore" color="primary" text-color="white" />
          <div class="q-ml-sm text-h6">Restaurar Respaldo</div>
        </q-card-section>
        <q-card-section class="q-pt-none">
          <p class="text-body2">
            Archivo: <strong>{{ pendingBackupFile?.name }}</strong>
          </p>
          <q-option-group
            v-model="restoreMode"
            :options="[
              {
                label: 'Reemplazar todos los datos actuales con el respaldo (Recomendado)',
                value: 'replace',
              },
              {
                label: 'Combinar (añadir registros del respaldo a los actuales)',
                value: 'merge',
              },
            ]"
            color="primary"
          />
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat label="Cancelar" v-close-popup />
          <q-btn
            color="primary"
            label="Restaurar Ahora"
            :loading="isRestoring"
            @click="confirmRestoreBackup"
          />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { useQuasar } from 'quasar';
import { useSettings } from 'src/composables/useSettings';
import { useLanguage } from 'src/composables/useLanguage';
import { formatCurrency, formatDate } from 'src/utils/formatters';
import {
  exportFullBackup,
  restoreFullBackupFromFile,
  downloadProductTemplateExcel,
  downloadExpenseTemplateExcel,
} from 'src/utils/backupService';
import { useVersionManager } from 'src/utils/versionManager';
import { showErrorNotification, showSuccessNotification } from 'src/utils/notifications';

const $q = useQuasar();
const { settings, saveSettings, addCategory, removeCategory } = useSettings();
const { setLanguage } = useLanguage();
const { updateState, getEffectiveVersion, checkForUpdates } = useVersionManager();

const effectiveVersion = computed(() => getEffectiveVersion());

const localeOptions = [
  { label: 'Venezuela / LATAM (1.234,56)', value: 'es-VE' },
  { label: 'Colombia (1.234,56)', value: 'es-CO' },
  { label: 'México (1,234.56)', value: 'es-MX' },
  { label: 'Argentina (1.234,56)', value: 'es-AR' },
  { label: 'Perú (1,234.56)', value: 'es-PE' },
  { label: 'España (1.234,56)', value: 'es-ES' },
  { label: 'Estados Unidos (1,234.56)', value: 'en-US' },
];

const currencySymbolOptions = ['$', 'Bs', 'COP', 'MXN', 'S/', 'ARS', '€'];

const newCategoryName = ref('');
const newCategorySeparate = ref(false);
const newCategoryZeroCost = ref(false);

function handleAddCategory() {
  const name = newCategoryName.value.trim();
  if (!name) return;
  addCategory({
    name,
    color: newCategorySeparate.value ? 'accent' : 'primary',
    separateAccounting: newCategorySeparate.value,
    allowZeroCost: newCategoryZeroCost.value,
  });
  newCategoryName.value = '';
  newCategorySeparate.value = false;
  newCategoryZeroCost.value = false;
  showSuccessNotification('Categoría añadida con éxito.');
}

function handleRemoveCategory(catId: string) {
  if (removeCategory(catId)) {
    showSuccessNotification('Categoría eliminada.');
  }
}

// --- RESPALDO Y RESTAURACIÓN ---
const backupFileInput = ref<HTMLInputElement | null>(null);
const pendingBackupFile = ref<File | null>(null);
const isRestoreDialogVisible = ref(false);
const restoreMode = ref<'replace' | 'merge'>('replace');
const isRestoring = ref(false);

async function handleExportBackup() {
  await exportFullBackup();
}

function triggerBackupInput() {
  backupFileInput.value?.click();
}

function handleBackupFileSelected(event: Event) {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  if (!file) return;
  pendingBackupFile.value = file;
  isRestoreDialogVisible.value = true;
  target.value = '';
}

async function confirmRestoreBackup() {
  if (!pendingBackupFile.value) return;
  isRestoring.value = true;
  try {
    const result = await restoreFullBackupFromFile(pendingBackupFile.value, restoreMode.value);
    showSuccessNotification(
      `Respaldo restaurado: ${result.productsCount} productos, ${result.salesCount} ventas y ${result.transactionsCount} transacciones.`,
    );
    isRestoreDialogVisible.value = false;
    pendingBackupFile.value = null;
  } catch (error) {
    showErrorNotification(
      error instanceof Error ? error.message : 'Error al restaurar el respaldo.',
    );
  } finally {
    isRestoring.value = false;
  }
}

// --- CHEQUEO MANUAL DE ACTUALIZACIÓN ---
async function handleManualUpdateCheck() {
  const res = await checkForUpdates({ manual: true });
  if (res.status === 'offline') {
    showErrorNotification('Sin conexión a internet. La app sigue funcionando en modo local.');
  } else if (res.status === 'silent-applied' && res.manifest) {
    showSuccessNotification(
      `Parche v${res.manifest.latestVersion} aplicado automáticamente sin descargar APK.`,
    );
  } else if (res.status === 'prompt-required' && res.manifest) {
    showSuccessNotification(`Nueva versión v${res.manifest.latestVersion} disponible.`);
  } else {
    showSuccessNotification(
      `Ya tienes la última versión disponible para tu canal (${settings.value.updateChannel}).`,
    );
  }
}
</script>

<style>
.hidden {
  display: none;
}
</style>
