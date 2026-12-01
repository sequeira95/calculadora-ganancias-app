<template>
  <q-card style="width: 460px; max-width: 94vw">
    <q-card-section class="bg-primary text-white row items-center justify-between q-py-sm q-px-md">
      <div class="text-h6">{{ isEditing ? 'Editar Producto' : 'Añadir Nuevo Producto' }}</div>
      <q-btn icon="close" flat round dense v-close-popup />
    </q-card-section>

    <q-form @submit.prevent="submitForm" lazy-rules>
      <q-card-section class="q-pa-md">
        <div class="row q-col-gutter-sm">
          <div class="col-12">
            <q-input
              v-model="productData.nombre"
              label="Nombre del Producto"
              outlined
              dense
              hide-bottom-space
              :rules="[(val) => !!val || 'El nombre es requerido']"
              autofocus
            />
          </div>

          <div class="col-12">
            <q-select
              v-model="productData.categoryId"
              :options="categoryOptions"
              label="Categoría / Línea"
              outlined
              dense
              hide-bottom-space
              emit-value
              map-options
              @update:model-value="handleCategoryChange"
            />
          </div>

          <div class="col-6">
            <q-checkbox
              v-model="productData.isCustom"
              label="Balance separado"
              dense
              @update:model-value="handleCustomCheckbox"
            >
              <q-tooltip>Contabiliza sus ganancias aparte del balance general</q-tooltip>
            </q-checkbox>
          </div>

          <div class="col-6">
            <q-checkbox
              v-model="productData.allowZeroCost"
              label="Permitir costo 0"
              dense
            >
              <q-tooltip>Útil para servicios, mano de obra o trabajos a medida</q-tooltip>
            </q-checkbox>
          </div>

          <div class="col-12">
            <NumericInput
              v-model="productData.cantidadInventario"
              label="Cantidad en Inventario"
              format="integer"
              hide-bottom-space
              :rules="[
                (val: string) =>
                  costMode === 'unit'
                    ? parseInt(val || '0', 10) >= 0 || 'Cantidad inválida'
                    : (val && parseInt(val, 10) > 0) || 'La cantidad debe ser mayor a 0',
              ]"
            />
          </div>

          <div class="col-12">
            <div
              class="row no-wrap q-pa-xs"
              :class="$q.dark.isActive ? 'bg-grey-9' : 'bg-grey-2'"
              style="border-radius: 10px; border: 1px solid var(--app-border); gap: 4px"
            >
              <q-btn
                flat
                dense
                no-caps
                label="Costo Total (Lote)"
                class="col text-caption text-weight-medium"
                :class="
                  costMode === 'total'
                    ? $q.dark.isActive
                      ? 'bg-primary text-white'
                      : 'bg-white text-primary shadow-1'
                    : 'text-grey-7'
                "
                style="border-radius: 8px; min-height: 30px"
                @click="costMode = 'total'"
              />
              <q-btn
                flat
                dense
                no-caps
                label="Costo Unitario"
                class="col text-caption text-weight-medium"
                :class="
                  costMode === 'unit'
                    ? $q.dark.isActive
                      ? 'bg-primary text-white'
                      : 'bg-white text-primary shadow-1'
                    : 'text-grey-7'
                "
                style="border-radius: 8px; min-height: 30px"
                @click="costMode = 'unit'"
              />
            </div>
          </div>

          <div class="col-12 col-sm-6">
            <NumericInput
              v-if="costMode === 'total'"
              v-model="productData.costoTotal"
              label="Costo Total del Lote"
              format="currency"
              hide-bottom-space
              :rules="[
                (val: string) =>
                  allowsZeroCost ||
                  (val && parseInt(val.replace(/\D/g, ''), 10) > 0) ||
                  'El costo debe ser mayor a 0',
              ]"
            />
            <NumericInput
              v-else
              v-model="productData.costoUnitarioDirecto"
              label="Costo Unitario"
              format="currency"
              hide-bottom-space
              :rules="[
                (val: string) =>
                  allowsZeroCost ||
                  (val && parseInt(val.replace(/\D/g, ''), 10) > 0) ||
                  'El costo unitario debe ser mayor a 0',
              ]"
            />
          </div>

          <div class="col-12 col-sm-6">
            <NumericInput
              v-model="productData.precioVentaUnitario"
              label="Precio de Venta Unit."
              format="currency"
              hide-bottom-space
              :rules="[
                (val: string) =>
                  (val && parseInt(val.replace(/\D/g, ''), 10) > 0) ||
                  'El precio debe ser mayor a 0',
              ]"
            />
          </div>

          <div class="col-12">
            <div
              class="q-pa-sm rounded-borders"
              :class="$q.dark.isActive ? 'bg-grey-9 text-grey-2' : 'bg-grey-2 text-grey-9'"
              style="border-radius: 10px"
            >
              <div class="row justify-between text-caption">
                <span>Costo Unitario:</span>
                <strong class="tabular-nums">{{ formatCurrency(previewUnitCost) }}</strong>
              </div>
              <div class="row justify-between text-caption">
                <span>Ganancia por Unidad:</span>
                <strong
                  class="tabular-nums"
                  :class="previewUnitProfit >= 0 ? 'text-positive' : 'text-negative'"
                >
                  {{ formatCurrency(previewUnitProfit) }}
                </strong>
              </div>
              <div class="row justify-between text-caption">
                <span>Margen sobre Venta:</span>
                <strong class="tabular-nums">{{ previewMarginPercent.toFixed(1) }}%</strong>
              </div>
            </div>
          </div>
        </div>
      </q-card-section>

      <q-separator />

      <q-card-actions align="right" class="q-px-md q-py-sm">
        <q-btn label="Cancelar" color="grey-7" flat v-close-popup />
        <q-btn label="Guardar Producto" color="primary" type="submit" />
      </q-card-actions>
    </q-form>
  </q-card>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useQuasar } from 'quasar';
import type { Product } from 'src/types/models';
import NumericInput from 'src/components/NumericInput.vue';
import { calculateUnitCost } from 'src/utils/calculations';
import { formatCurrency } from 'src/utils/formatters';
import { useSettings } from 'src/composables/useSettings';

interface Props {
  productToEdit?: Product | null;
}
const props = defineProps<Props>();

const emit = defineEmits<(e: 'save', payload: Product) => void>();

const $q = useQuasar();
const { settings, resolveProductCategory } = useSettings();

const costMode = ref<'total' | 'unit'>('total');

const productData = ref({
  id: undefined as number | undefined,
  nombre: '',
  cantidadInventario: 1,
  costoTotal: 0,
  costoUnitarioDirecto: 0,
  precioVentaUnitario: 0,
  isCustom: false,
  allowZeroCost: false,
  categoryId: 'general',
});

const categoryOptions = computed(() =>
  settings.value.categories.map((cat) => ({
    label: cat.separateAccounting ? `${cat.name} (Balance separado)` : cat.name,
    value: cat.id,
  })),
);

const selectedCategory = computed(() =>
  settings.value.categories.find((c) => c.id === productData.value.categoryId),
);

const allowsZeroCost = computed(
  () => productData.value.allowZeroCost || !!selectedCategory.value?.allowZeroCost,
);

const previewUnitCost = computed(() => {
  if (costMode.value === 'unit') {
    return productData.value.costoUnitarioDirecto;
  }
  return calculateUnitCost(productData.value.costoTotal, productData.value.cantidadInventario);
});

const previewUnitProfit = computed(
  () => productData.value.precioVentaUnitario - previewUnitCost.value,
);

const previewMarginPercent = computed(() => {
  if (productData.value.precioVentaUnitario <= 0) return 0;
  return (previewUnitProfit.value / productData.value.precioVentaUnitario) * 100;
});

function handleCategoryChange(catId: string) {
  const cat = settings.value.categories.find((c) => c.id === catId);
  if (cat) {
    productData.value.isCustom = cat.separateAccounting;
    productData.value.allowZeroCost = cat.allowZeroCost;
  }
}

function handleCustomCheckbox(val: boolean) {
  if (val && productData.value.categoryId === 'general') {
    const customCat = settings.value.categories.find((c) => c.separateAccounting);
    if (customCat) {
      productData.value.categoryId = customCat.id;
    }
  } else if (!val && selectedCategory.value?.separateAccounting) {
    productData.value.categoryId = 'general';
  }
}

const isEditing = computed(() => !!props.productToEdit);

watch(
  () => props.productToEdit,
  (newProduct) => {
    if (newProduct) {
      const resolvedCat = resolveProductCategory(newProduct);
      productData.value = {
        id: newProduct.id,
        nombre: newProduct.nombre,
        cantidadInventario: newProduct.cantidadInventario,
        costoTotal: newProduct.costoUnitario * newProduct.cantidadInventario,
        costoUnitarioDirecto: newProduct.costoUnitario,
        precioVentaUnitario: newProduct.precioVentaUnitario,
        isCustom: newProduct.isCustom || resolvedCat.separateAccounting,
        allowZeroCost: newProduct.costoUnitario === 0 || resolvedCat.allowZeroCost,
        categoryId: resolvedCat.id,
      };
    } else {
      productData.value = {
        id: undefined,
        nombre: '',
        cantidadInventario: 1,
        costoTotal: 0,
        costoUnitarioDirecto: 0,
        precioVentaUnitario: 0,
        isCustom: false,
        allowZeroCost: false,
        categoryId: 'general',
      };
    }
  },
  { immediate: true },
);

function submitForm() {
  const { id, nombre, cantidadInventario, precioVentaUnitario, isCustom, categoryId } =
    productData.value;
  const safeQty = Math.max(0, cantidadInventario);
  const costoUnitario = previewUnitCost.value;

  const finalProduct: Product = {
    ...(id !== undefined && { id }),
    nombre: nombre.trim(),
    cantidadInventario: safeQty,
    costoUnitario,
    precioVentaUnitario,
    isCustom,
    categoryId,
  };
  emit('save', finalProduct);
}
</script>
