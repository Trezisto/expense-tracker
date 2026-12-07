import { Category, ExchangeRates } from './types';

/** Color palettes indexed by Category.colorIndex. */
export const CATEGORY_PALETTE = [
  { headerBg: '#e3f2fd', pieFills: ['#1565c0', '#1976d2', '#1e88e5', '#2196f3', '#42a5f5'] },
  { headerBg: '#fff3e0', pieFills: ['#e65100', '#f57c00', '#fb8c00', '#ffa726', '#ffb74d'] },
  { headerBg: '#f3e5f5', pieFills: ['#6a1b9a', '#7b1fa2', '#8e24aa', '#9c27b0', '#ab47bc'] },
  { headerBg: '#e8f5e9', pieFills: ['#2e7d32', '#388e3c', '#43a047', '#66bb6a', '#81c784'] },
  { headerBg: '#fce4ec', pieFills: ['#880e4f', '#ad1457', '#c2185b', '#d81b60', '#e91e63'] },
  { headerBg: '#e0f7fa', pieFills: ['#006064', '#00838f', '#0097a7', '#00acc1', '#00bcd4'] },
] as const;

export const REMAINING_COLOR = '#43a047';

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'necessary', name: 'Necessary', colorIndex: 0 },
  { id: 'optional', name: 'Optional', colorIndex: 1 },
];

export const DEFAULT_EXCHANGE_RATES: ExchangeRates = {
  perUnitMDL: { MDL: 1, USD: 18.0, EUR: 19.5 },
  fetchedAt: null,
};
