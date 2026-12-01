// src/utils/receiptService.ts

import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import type { AppSettings, Sale } from 'src/types/models';
import { getActiveSettings } from '../composables/useSettings.ts';
import { formatCurrency, formatDate } from './formatters.ts';
import { showErrorNotification, showSuccessNotification } from './notifications.ts';

/**
 * Genera el texto limpio de un comprobante / nota de entrega para el cliente.
 * GARANTÍA DE PRIVACIDAD: Nunca incluye costos unitarios, márgenes ni ganancias internas.
 */
export function buildCustomerReceiptText(
  sale: Sale,
  settings: AppSettings = getActiveSettings(),
): string {
  const businessName = (settings.businessName || 'Comprobante de Venta').trim();
  const dateStr = formatDate(sale.date, 'DD/MM/YYYY HH:mm');
  const customer = (sale.customerName || 'Cliente').trim();
  const receiptNo = sale.id ? `#${String(sale.id).padStart(4, '0')}` : '';

  const lines: string[] = [
    `*${businessName}*`,
    `Comprobante de Venta ${receiptNo}`.trim(),
    `Fecha: ${dateStr}`,
    `Cliente: ${customer}`,
    '--------------------------------',
  ];

  for (const item of sale.items) {
    lines.push(
      `• ${item.quantity}x ${item.nombre} (${formatCurrency(item.unitPrice)}) = *${formatCurrency(item.total)}*`,
    );
  }

  lines.push('--------------------------------');
  lines.push(`*TOTAL: ${formatCurrency(sale.total)}*`);

  if (settings.receiptFooterNote && settings.receiptFooterNote.trim()) {
    lines.push('');
    lines.push(settings.receiptFooterNote.trim());
  }

  return lines.join('\n');
}

/**
 * Normaliza un teléfono opcional. Si está vacío, devuelve string vacío
 * (WhatsApp permite abrir wa.me/?text=... para elegir el contacto manualmente).
 */
export function sanitizePhoneForWhatsApp(rawPhone?: string): string {
  if (!rawPhone) return '';
  return rawPhone.replace(/\D/g, '');
}

export function openWhatsAppReceipt(sale: Sale, optionalPhone?: string): void {
  const text = buildCustomerReceiptText(sale);
  const encodedText = encodeURIComponent(text);
  const cleanPhone = sanitizePhoneForWhatsApp(optionalPhone ?? sale.customerPhone);

  const url = cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`;

  window.open(url, '_blank', 'noopener,noreferrer');
}

export async function copyReceiptToClipboard(sale: Sale): Promise<void> {
  try {
    const text = buildCustomerReceiptText(sale);
    await navigator.clipboard.writeText(text);
    showSuccessNotification('Comprobante copiado al portapapeles.');
  } catch {
    showErrorNotification('No se pudo copiar el comprobante.');
  }
}

export async function shareReceiptNative(sale: Sale): Promise<void> {
  const text = buildCustomerReceiptText(sale);
  if (Capacitor.getPlatform() !== 'web' || typeof navigator.share === 'function') {
    try {
      await Share.share({
        title: `Comprobante - ${getActiveSettings().businessName}`,
        text,
        dialogTitle: 'Compartir comprobante',
      });
      return;
    } catch {
      // Si el usuario cancela el menú nativo, no mostrar error
      return;
    }
  }
  await copyReceiptToClipboard(sale);
}

export function printReceiptTicket(sale: Sale): void {
  const settings = getActiveSettings();
  const businessName = (settings.businessName || 'Comprobante de Venta').trim();
  const dateStr = formatDate(sale.date, 'DD/MM/YYYY HH:mm');
  const receiptNo = sale.id ? `#${String(sale.id).padStart(4, '0')}` : '';

  const rowsHtml = sale.items
    .map(
      (item) => `
      <tr>
        <td style="padding:4px 0;">${item.nombre}</td>
        <td style="padding:4px 8px;text-align:center;">${item.quantity}</td>
        <td style="padding:4px 8px;text-align:right;">${formatCurrency(item.unitPrice)}</td>
        <td style="padding:4px 0;text-align:right;font-weight:600;">${formatCurrency(item.total)}</td>
      </tr>`,
    )
    .join('');

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Comprobante ${receiptNo}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 360px; margin: 20px auto; color: #111; }
    .header { text-align: center; border-bottom: 1px dashed #999; padding-bottom: 12px; margin-bottom: 12px; }
    .title { font-size: 18px; font-weight: 700; margin: 0 0 4px; }
    .meta { font-size: 12px; color: #555; margin: 2px 0; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th { border-bottom: 1px solid #ddd; text-align: left; padding-bottom: 6px; font-size: 11px; color: #666; }
    .total-box { border-top: 1px dashed #999; margin-top: 12px; padding-top: 10px; display: flex; justify-content: space-between; font-size: 16px; font-weight: 700; }
    .footer { text-align: center; margin-top: 16px; font-size: 12px; color: #666; }
  </style>
</head>
<body>
  <div class="header">
    <div class="title">${businessName}</div>
    <div class="meta">Comprobante de Venta ${receiptNo}</div>
    <div class="meta">Fecha: ${dateStr}</div>
    <div class="meta">Cliente: ${sale.customerName}</div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Producto</th>
        <th style="text-align:center;">Cant.</th>
        <th style="text-align:right;">Unit.</th>
        <th style="text-align:right;">Subtotal</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="total-box">
    <span>TOTAL</span>
    <span>${formatCurrency(sale.total)}</span>
  </div>
  <div class="footer">${settings.receiptFooterNote || ''}</div>
  <script>window.onload = () => { window.print(); };</script>
</body>
</html>`;

  const printWin = window.open('', '_blank', 'width=420,height=600');
  if (printWin) {
    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
  }
}
