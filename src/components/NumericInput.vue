<template>
  <q-input
    ref="qInputRef"
    v-model="displayModel"
    :label="label"
    type="text"
    inputmode="numeric"
    outlined
    dense
    :input-class="format === 'currency' ? 'text-right' : ''"
    @keydown="onNumericInput"
    @focus="moveCursorToEnd"
    @click="moveCursorToEnd"
    @mouseup="moveCursorToEnd"
    v-bind="$attrs"
  />
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { formatNumericValue } from 'src/utils/formatters';

const props = defineProps<{
  modelValue: number;
  label?: string;
  format?: 'integer' | 'currency';
}>();

const emit = defineEmits<(e: 'update:modelValue', value: number) => void>();

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const qInputRef = ref<any>(null);

defineExpose({
  validate: () => qInputRef.value?.validate(),
});

const MAX_CENTS = 999_999_999_999; // Hasta 9,999,999,999.99

function getNativeInput(): HTMLInputElement | null {
  const el = qInputRef.value?.$el as HTMLElement | undefined;
  return el ? el.querySelector('input') : null;
}

function forceCursorToEnd() {
  if (props.format !== 'currency') return;
  const input = getNativeInput();
  if (!input || document.activeElement !== input) return;
  const len = input.value.length;
  input.setSelectionRange(len, len);
}

const displayModel = computed({
  get: () => {
    if (props.format === 'currency') {
      return formatNumericValue(props.modelValue);
    }
    return String(props.modelValue);
  },
  set: (newValue: string) => {
    const digitsOnly = String(newValue).replace(/\D/g, '');
    const numberValue = parseInt(digitsOnly, 10) || 0;

    if (props.format === 'currency') {
      const clampedCents = Math.min(MAX_CENTS, numberValue);
      emit('update:modelValue', clampedCents / 100);
      void nextTick(() => {
        forceCursorToEnd();
      });
    } else {
      emit('update:modelValue', numberValue);
    }
  },
});

watch(
  () => props.modelValue,
  () => {
    if (props.format === 'currency') {
      void nextTick(() => {
        forceCursorToEnd();
      });
    }
  },
);

function onNumericInput(evt: KeyboardEvent) {
  if (props.format === 'currency') {
    if (['Tab', 'Enter', 'Escape'].includes(evt.key)) {
      return;
    }

    // Permitir atajos de copiar/pegar/seleccionar todo
    if ((evt.ctrlKey || evt.metaKey) && ['a', 'c', 'v', 'x'].includes(evt.key.toLowerCase())) {
      return;
    }

    // En Android IME a veces key es 'Unidentified'; dejamos que displayModel.set lo procese
    if (evt.key === 'Unidentified') {
      return;
    }

    const currentCents = Math.max(0, Math.round((props.modelValue || 0) * 100));

    if (/^[0-9]$/.test(evt.key)) {
      evt.preventDefault();
      const digit = parseInt(evt.key, 10);
      const nextCents = currentCents * 10 + digit;
      if (nextCents <= MAX_CENTS) {
        emit('update:modelValue', nextCents / 100);
      }
      void nextTick(() => {
        forceCursorToEnd();
      });
      return;
    }

    if (evt.key === 'Backspace') {
      evt.preventDefault();
      const nextCents = Math.floor(currentCents / 10);
      emit('update:modelValue', nextCents / 100);
      void nextTick(() => {
        forceCursorToEnd();
      });
      return;
    }

    if (evt.key === 'Delete') {
      evt.preventDefault();
      emit('update:modelValue', 0);
      void nextTick(() => {
        forceCursorToEnd();
      });
      return;
    }

    // Bloquear flechas/Home/End y cualquier otra tecla para mantener cursor fijo al final (ATM)
    evt.preventDefault();
    forceCursorToEnd();
    return;
  }

  if (
    !/^[0-9]$/.test(evt.key) &&
    !['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab', 'Enter'].includes(evt.key)
  ) {
    evt.preventDefault();
  }
}

function moveCursorToEnd() {
  if (props.format !== 'currency') return;
  setTimeout(() => {
    forceCursorToEnd();
  }, 0);
}
</script>
