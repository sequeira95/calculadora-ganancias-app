// src/types/models.ts

export type AppTheme = 'light' | 'dark' | 'pastel';
export type AppLanguage = 'es' | 'en';
export type UIMode = 'classic-v1' | 'modern-v2';
export type UpdateChannel = 'v1-classic' | 'v2-stable';
export type CurrencyPosition = 'prefix' | 'suffix';
export type PaymentStatus = 'paid' | 'partial' | 'pending';

export interface BusinessCategory {
  id: string;
  name: string;
  color: string;
  /** Si es true, sus ventas/ganancias se contabilizan en el indicador separado (ej. Personalizados) */
  separateAccounting: boolean;
  /** Si es true, permite registrar productos o servicios con costo 0 */
  allowZeroCost: boolean;
}

export interface AppSettings {
  businessName: string;
  businessLogo?: string;
  language: AppLanguage;
  locale: string;
  currencySymbol: string;
  currencyPosition: CurrencyPosition;
  showCurrencySymbol: boolean;
  trackInventoryStock: boolean;
  lowStockThreshold: number;
  enableReceipts: boolean;
  receiptFooterNote: string;
  enableMultiCurrency: boolean;
  secondaryCurrencySymbol: string;
  exchangeRate: number;
  enablePaymentTracking: boolean;
  paymentMethods: string[];
  categories: BusinessCategory[];
  uiMode: UIMode;
  updateChannel: UpdateChannel;
  autoSilentUpdates: boolean;
  dataSaverMode: boolean;
  wifiOnlySync: boolean;
  cloudSyncEnabled: boolean;
  cloudEndpoint?: string;
}

export interface Product {
  id?: number;
  nombre: string;
  cantidadInventario: number;
  costoUnitario: number;
  precioVentaUnitario: number;
  cantidadVendida?: number;
  comment?: string;
  isCustom?: boolean;
  categoryId?: string;
  updatedAt?: number;
}

export interface Expense {
  id?: number;
  nombre: string;
  valor: number;
  cantidad?: number;
  comment?: string;
  categoryId?: string;
  updatedAt?: number;
}

export interface SoldProduct {
  id?: number;
  productId: number;
  nombre: string;
  cantidadVendida: number;
  costoUnitario: number;
  precioVentaUnitario: number;
  ganancia: number;
  saleDate: number;
}

export interface Transaction {
  id?: number;
  saleId?: number; // Enlace exacto con la venta (factura) padre
  type: 'sale' | 'expense'; // Para diferenciar el tipo
  date: number; // Timestamp de la transacción
  name: string; // Nombre del producto o gasto
  quantity: number; // Cantidad vendida o incurrida
  unitCost: number; // Costo unitario (para productos) o valor (para gastos)
  unitPrice?: number; // Precio de venta (solo para ventas)
  profit?: number; // Ganancia (solo para ventas)
  total: number; // Monto total (positivo para ventas, negativo para gastos)
  comment?: string; // Comentario opcional de la transacción
  isCustom?: boolean; // Indica si pertenece a una categoría de contabilidad separada
  categoryId?: string;
  updatedAt?: number;
}

export interface SaleItem {
  itemId?: string; // Clave única por ítem (evita duplicados cuando productId = 0)
  productId: number;
  nombre: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  total: number;
  profit: number;
  isCustom: boolean;
  categoryId?: string;
}

export interface Sale {
  id?: number;
  date: number;
  customerName: string;
  customerPhone?: string;
  paymentMethod?: string;
  paymentStatus?: PaymentStatus;
  amountPaid?: number;
  total: number;
  totalProfit: number;
  items: SaleItem[];
  updatedAt?: number;
}

export interface Customer {
  id?: number;
  name: string;
  phone?: string;
  notes?: string;
  updatedAt?: number;
}

export interface CashClosing {
  id?: number;
  date: number;
  closedAt: number;
  openingCash: number;
  totalSales: number;
  totalCollected: number;
  totalPendingCredit: number;
  totalExpenses: number;
  cashInDrawerExpected: number;
  cashCounted: number;
  difference: number;
  byMethod: Record<string, number>;
  notes?: string;
  updatedAt?: number;
}
