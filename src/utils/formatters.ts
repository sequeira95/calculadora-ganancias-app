// src/utils/formatters.ts

import { date as qDate } from 'quasar';
import { getActiveSettings } from '../composables/useSettings.ts';

export function formatNumericValue(value: number, locale?: string): string {
  const active = getActiveSettings();
  const safeValue = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat(locale || active.locale || 'es-VE', {
    style: 'decimal',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safeValue);
}

export function formatCurrency(value: number, locale?: string): string {
  const active = getActiveSettings();
  const formattedNumber = formatNumericValue(value, locale);

  if (!active.showCurrencySymbol || !active.currencySymbol.trim()) {
    return formattedNumber;
  }

  const symbol = active.currencySymbol.trim();
  return active.currencyPosition === 'suffix'
    ? `${formattedNumber} ${symbol}`
    : `${symbol} ${formattedNumber}`;
}

export function formatSecondaryCurrency(value: number, locale?: string): string {
  const active = getActiveSettings();
  const rate = Number.isFinite(active.exchangeRate) && active.exchangeRate > 0 ? active.exchangeRate : 1;
  const converted = (Number.isFinite(value) ? value : 0) * rate;
  const formattedNumber = formatNumericValue(converted, locale);
  const symbol = (active.secondaryCurrencySymbol || 'Bs').trim();
  return `${formattedNumber} ${symbol}`;
}

export function formatDate(timestamp: number, pattern = 'DD/MM/YYYY'): string {
  if (!Number.isFinite(timestamp)) return '';
  return qDate.formatDate(timestamp, pattern);
}
