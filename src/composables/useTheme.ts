// src/composables/useTheme.ts

import { ref } from 'vue';
import { useQuasar } from 'quasar';
import type { AppTheme } from 'src/types/models';

const THEME_STORAGE_KEY = 'user-theme';
const currentTheme = ref<AppTheme>('light');

function isValidTheme(value: string | null): value is AppTheme {
  return value === 'light' || value === 'dark' || value === 'pastel';
}

export function useTheme() {
  const $q = useQuasar();

  function applyTheme(themeName: AppTheme) {
    currentTheme.value = themeName;
    localStorage.setItem(THEME_STORAGE_KEY, themeName);

    $q.dark.set(themeName === 'dark');

    if (themeName === 'pastel') {
      document.body.classList.add('theme-pastel');
    } else {
      document.body.classList.remove('theme-pastel');
    }
  }

  function initTheme() {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    applyTheme(isValidTheme(saved) ? saved : 'light');
  }

  return {
    currentTheme,
    applyTheme,
    initTheme,
  };
}
