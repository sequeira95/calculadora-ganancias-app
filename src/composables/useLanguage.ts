// src/composables/useLanguage.ts

import { Quasar, type QuasarLanguage } from 'quasar';
import { useI18n } from 'vue-i18n';
import type { AppLanguage } from 'src/types/models';
import { useSettings } from 'src/composables/useSettings';

const langModules = import.meta.glob<{ default: QuasarLanguage }>(
  '../../node_modules/quasar/lang/(es|en-US).js',
);

export async function applyQuasarLanguage(lang: AppLanguage): Promise<void> {
  const fileKey =
    lang === 'en'
      ? '../../node_modules/quasar/lang/en-US.js'
      : '../../node_modules/quasar/lang/es.js';

  const loader = langModules[fileKey];
  if (!loader) return;
  try {
    const mod = await loader();
    Quasar.lang.set(mod.default);
  } catch (err) {
    console.error('Error loading Quasar language pack:', err);
  }
}

export function useLanguage() {
  const { locale, t } = useI18n();
  const { settings, saveSettings } = useSettings();

  async function setLanguage(lang: AppLanguage): Promise<void> {
    locale.value = lang;
    saveSettings({ language: lang });
    await applyQuasarLanguage(lang);
  }

  return {
    currentLanguage: locale,
    settings,
    setLanguage,
    t,
  };
}
