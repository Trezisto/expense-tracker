import { v4 as uuidv4 } from 'uuid';
import { AppData, Category, CurrencyCode, CURRENCIES, ExchangeRates, Expense } from '../types';
import { cleanMonthKey } from './months';
import { DEFAULT_CATEGORIES, DEFAULT_EXCHANGE_RATES, CATEGORY_PALETTE } from '../constants';

const KEY = 'expense-tracker-v2';

export const MAX_MONTHS = 120;

/** Clamp a money value to a finite, non-negative number. */
export function cleanAmount(n: unknown): number {
  const v = Number(n);
  return Number.isFinite(v) && v > 0 ? v : 0;
}

/** Clamp an amortisation period to a whole number of months in [1, MAX_MONTHS]. */
export function cleanMonths(n: unknown): number {
  const v = Math.floor(Number(n));
  if (!Number.isFinite(v) || v < 1) return 1;
  return Math.min(v, MAX_MONTHS);
}

/** Write the whole app state. Returns false if the browser refused (quota, private mode). */
export function saveData(data: AppData): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

function normalizeRates(raw: unknown): ExchangeRates {
  if (!isObj(raw) || !isObj(raw.perUnitMDL)) return DEFAULT_EXCHANGE_RATES;
  const pick = (c: 'USD' | 'EUR') => {
    const v = Number((raw.perUnitMDL as Record<string, unknown>)[c]);
    return Number.isFinite(v) && v > 0 ? v : DEFAULT_EXCHANGE_RATES.perUnitMDL[c];
  };
  return {
    perUnitMDL: { MDL: 1, USD: pick('USD'), EUR: pick('EUR') },
    fetchedAt: typeof raw.fetchedAt === 'string' ? raw.fetchedAt : null,
  };
}

function normalizeCategories(raw: unknown): Category[] {
  if (!Array.isArray(raw)) return DEFAULT_CATEGORIES;
  const cats = raw
    .filter((c): c is Record<string, unknown> => isObj(c) && typeof c.id === 'string' && c.id !== '')
    .map((c, i) => ({
      id: c.id as string,
      name: typeof c.name === 'string' ? c.name : (c.id as string),
      colorIndex: Number.isInteger(c.colorIndex) ? Math.abs(c.colorIndex as number) % CATEGORY_PALETTE.length : i % CATEGORY_PALETTE.length,
    }));
  return cats.length > 0 ? cats : DEFAULT_CATEGORIES;
}

/** The optional schedule fields of an Expense, left out entirely when unset. */
export function withSchedule(startMonth: unknown, oneOff: unknown): Pick<Expense, 'startMonth' | 'oneOff'> {
  const start = cleanMonthKey(startMonth);
  return {
    ...(start ? { startMonth: start } : {}),
    ...(oneOff === true ? { oneOff: true } : {}),
  };
}

function normalizeExpenses(raw: unknown, categories: Category[]): Expense[] {
  if (!Array.isArray(raw)) return [];
  const known = new Set(categories.map((c) => c.id));
  return raw
    .filter((e): e is Record<string, unknown> => isObj(e) && typeof e.category === 'string' && known.has(e.category))
    .map((e) => ({
      id: typeof e.id === 'string' && e.id ? e.id : uuidv4(),
      name: typeof e.name === 'string' ? e.name : '',
      amount: cleanAmount(e.amount),
      months: cleanMonths(e.months ?? 1),
      category: e.category as string,
      ...withSchedule(e.startMonth, e.oneOff),
    }));
}

/** Turn anything read from storage into a valid AppData, filling gaps from defaults. */
export function normalizeData(raw: unknown): AppData {
  const obj = isObj(raw) ? raw : {};
  const categories = normalizeCategories(obj.categories);
  return {
    salary: cleanAmount(obj.salary),
    expenses: normalizeExpenses(obj.expenses, categories),
    categories,
    activeCurrency: (CURRENCIES as readonly string[]).includes(obj.activeCurrency as string)
      ? (obj.activeCurrency as CurrencyCode)
      : 'MDL',
    exchangeRates: normalizeRates(obj.exchangeRates),
  };
}

/** Load saved data, migrating from v1 schema if needed. Never throws. */
export function loadData(): AppData | null {
  try {
    // Try v2 first
    const raw = localStorage.getItem(KEY);
    if (raw) return normalizeData(JSON.parse(raw));

    // Migrate from v1 (old schema had only salary + expenses without months/categories)
    const oldRaw = localStorage.getItem('expense-tracker-v1');
    if (oldRaw) {
      const old = JSON.parse(oldRaw);
      const migrated = normalizeData({
        salary: old?.salary,
        expenses: Array.isArray(old?.expenses) ? old.expenses.map((e: object) => ({ ...e, months: 1 })) : [],
        categories: DEFAULT_CATEGORIES,
      });
      saveData(migrated);
      return migrated;
    }

    return null;
  } catch {
    return null;
  }
}
