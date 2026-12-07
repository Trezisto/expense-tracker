import { AppData, CurrencyCode } from '../types';
import { DEFAULT_CATEGORIES, DEFAULT_EXCHANGE_RATES } from '../constants';

const KEY = 'expense-tracker-v2';

export function saveData(data: AppData): void {
  localStorage.setItem(KEY, JSON.stringify(data));
}

/** Load saved data, migrating from v1 schema if needed. */
export function loadData(): AppData | null {
  try {
    // Try v2 first
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as AppData;

    // Migrate from v1 (old schema had only salary + expenses without months/categories)
    const oldRaw = localStorage.getItem('expense-tracker-v1');
    if (oldRaw) {
      const old = JSON.parse(oldRaw) as {
        salary: number;
        expenses: Array<{ id: string; name: string; amount: number; category: string }>;
      };
      const migrated: AppData = {
        salary: old.salary,
        expenses: old.expenses.map((e) => ({ ...e, months: 1 })),
        categories: DEFAULT_CATEGORIES,
        activeCurrency: 'MDL' as CurrencyCode,
        exchangeRates: DEFAULT_EXCHANGE_RATES,
      };
      saveData(migrated);
      return migrated;
    }

    return null;
  } catch {
    return null;
  }
}
