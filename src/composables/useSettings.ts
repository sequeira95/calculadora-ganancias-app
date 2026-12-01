// src/composables/useSettings.ts

import { ref, computed } from 'vue';
import type { AppSettings, BusinessCategory, Product } from 'src/types/models';

export const SETTINGS_STORAGE_KEY = 'app-business-settings-v1';

export const DEFAULT_CATEGORIES: BusinessCategory[] = [
  {
    id: 'general',
    name: 'General',
    color: 'primary',
    separateAccounting: false,
    allowZeroCost: false,
  },
  {
    id: 'custom',
    name: 'Personalizados',
    color: 'accent',
    separateAccounting: true,
    allowZeroCost: true,
  },
];

export const DEFAULT_PAYMENT_METHODS: string[] = [
  'Efectivo',
  'Pago Móvil',
  'Transferencia',
  'Divisas ($)',
  'Tarjeta / Punto',
  'Zelle',
  'Mixto',
];

export function detectDefaultLanguage(): 'es' | 'en' {
  if (typeof navigator !== 'undefined' && navigator.language) {
    return navigator.language.toLowerCase().startsWith('en') ? 'en' : 'es';
  }
  return 'es';
}

export function createDefaultSettings(): AppSettings {
  return {
    businessName: 'Calculadora de Ganancias',
    businessLogo: '',
    language: detectDefaultLanguage(),
    locale: 'es-VE',
    currencySymbol: '$',
    currencyPosition: 'prefix',
    showCurrencySymbol: false,
    trackInventoryStock: false,
    lowStockThreshold: 5,
    enableReceipts: false,
    receiptFooterNote: '¡Gracias por su preferencia!',
    enableMultiCurrency: false,
    secondaryCurrencySymbol: 'Bs',
    exchangeRate: 1,
    enablePaymentTracking: false,
    paymentMethods: [...DEFAULT_PAYMENT_METHODS],
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    uiMode: 'classic-v1',
    updateChannel: 'v1-classic',
    autoSilentUpdates: true,
    dataSaverMode: true,
    wifiOnlySync: true,
    cloudSyncEnabled: false,
  };
}

function loadStoredSettings(): AppSettings {
  const defaults = createDefaultSettings();
  if (typeof localStorage === 'undefined') {
    return defaults;
  }
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const categories =
      Array.isArray(parsed.categories) && parsed.categories.length > 0
        ? parsed.categories
        : defaults.categories;

    return {
      ...defaults,
      ...parsed,
      categories,
    };
  } catch {
    return defaults;
  }
}

const settingsState = ref<AppSettings>(loadStoredSettings());

export function getActiveSettings(): AppSettings {
  return settingsState.value;
}

export function saveSettings(next: Partial<AppSettings>): AppSettings {
  settingsState.value = {
    ...settingsState.value,
    ...next,
  };
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settingsState.value));
  }
  return settingsState.value;
}

export function resetSettingsToDefault(): AppSettings {
  const defaults = createDefaultSettings();
  settingsState.value = defaults;
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(defaults));
  }
  return defaults;
}

/**
 * Resuelve la categoría de un producto manteniendo 100% compatibilidad con `isCustom`.
 */
export function resolveProductCategory(
  product: Pick<Product, 'categoryId' | 'isCustom'>,
  categories: BusinessCategory[] = settingsState.value.categories,
): BusinessCategory {
  if (product.categoryId) {
    const found = categories.find((c) => c.id === product.categoryId);
    if (found) return found;
  }
  if (product.isCustom) {
    const customCat =
      categories.find((c) => c.id === 'custom' || c.separateAccounting) ?? DEFAULT_CATEGORIES[1]!;
    return customCat;
  }
  return categories.find((c) => c.id === 'general') ?? categories[0] ?? DEFAULT_CATEGORIES[0]!;
}

export function useSettings() {
  const separateAccountingLabel = computed(() => {
    const separateCats = settingsState.value.categories.filter((c) => c.separateAccounting);
    if (separateCats.length === 1 && separateCats[0]) {
      return `Total ${separateCats[0].name}`;
    }
    if (separateCats.length > 1) {
      return 'Total Especiales';
    }
    return 'Total Personalizados';
  });

  function addCategory(category: Omit<BusinessCategory, 'id'> & { id?: string }): BusinessCategory {
    const id =
      category.id ||
      category.name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') ||
      `cat-${Date.now()}`;

    const newCat: BusinessCategory = {
      id,
      name: category.name.trim(),
      color: category.color || 'primary',
      separateAccounting: category.separateAccounting,
      allowZeroCost: category.allowZeroCost,
    };

    const existingIdx = settingsState.value.categories.findIndex((c) => c.id === id);
    const updated = [...settingsState.value.categories];
    if (existingIdx >= 0) {
      updated[existingIdx] = newCat;
    } else {
      updated.push(newCat);
    }
    saveSettings({ categories: updated });
    return newCat;
  }

  function removeCategory(categoryId: string): boolean {
    if (categoryId === 'general' || categoryId === 'custom') {
      return false; // Categorías base protegidas
    }
    const updated = settingsState.value.categories.filter((c) => c.id !== categoryId);
    saveSettings({ categories: updated });
    return true;
  }

  return {
    settings: settingsState,
    separateAccountingLabel,
    saveSettings,
    resetSettingsToDefault,
    addCategory,
    removeCategory,
    resolveProductCategory,
  };
}
