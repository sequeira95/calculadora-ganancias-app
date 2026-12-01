// src/boot/i18n.ts

import { defineBoot } from '#q-app/wrappers';
import { createI18n } from 'vue-i18n';
import messages from 'src/i18n';
import { getActiveSettings } from 'src/composables/useSettings';
import { applyQuasarLanguage } from 'src/composables/useLanguage';

export const i18n = createI18n({
  legacy: false,
  locale: getActiveSettings().language || 'es',
  fallbackLocale: 'es',
  messages,
});

export default defineBoot(({ app }) => {
  app.use(i18n);
  void applyQuasarLanguage(getActiveSettings().language || 'es');
});
