import { v4 as uuidv4 } from 'uuid';
import { AppData, Category, CurrencyCode, CURRENCIES, DayRates, ExchangeRates, Expense } from '../types';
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
    }));
}

const isCurrency = (v: unknown): v is CurrencyCode => (CURRENCIES as readonly string[]).includes(v as string);

function normalizeSalaryRates(raw: unknown): Record<string, DayRates> {
  const out: Record<string, DayRates> = {};
  if (!isObj(raw)) return out;
  for (const [date, r] of Object.entries(raw)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !isObj(r)) continue;
    const usd = Number(r.USD);
    const eur = Number(r.EUR);
    if (!(usd > 0 && Number.isFinite(usd)) || !(eur > 0 && Number.isFinite(eur))) continue;
    out[date] = { USD: usd, EUR: eur, ...(r.manual === true ? { manual: true } : {}) };
  }
  return out;
}

/** Turn anything read from storage into a valid AppData, filling gaps from defaults. */
export function normalizeData(raw: unknown): AppData {
  const obj = isObj(raw) ? raw : {};
  const categories = normalizeCategories(obj.categories);
  const salary = cleanAmount(obj.salary);
  // Data saved before salary currencies existed has only the MDL figure: keep it fixed in MDL.
  const hasCurrency = isCurrency(obj.salaryCurrency);
  return {
    salary,
    salaryAmount: hasCurrency ? cleanAmount(obj.salaryAmount) : salary,
    salaryCurrency: hasCurrency ? (obj.salaryCurrency as CurrencyCode) : 'MDL',
    salaryRates: normalizeSalaryRates(obj.salaryRates),
    expenses: normalizeExpenses(obj.expenses, categories),
    categories,
    activeCurrency: isCurrency(obj.activeCurrency) ? obj.activeCurrency : 'MDL',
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
