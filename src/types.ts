export const CURRENCIES = ['MDL', 'EUR', 'USD'] as const;
export type CurrencyCode = (typeof CURRENCIES)[number];

export const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  MDL: 'L',
  EUR: '€',
  USD: '$',
};

export interface Expense {
  id: string;
  name: string;
  /** Total amount stored in MDL (base currency). */
  amount: number;
  /** Amortisation period in months. Monthly effective cost = amount / months. Default 1. */
  months: number;
  /** References a Category.id. */
  category: string;
}

export interface Category {
  id: string;
  name: string;
  /** Index into CATEGORY_PALETTE for consistent theming. */
  colorIndex: number;
}

export interface ExchangeRates {
  /** How many MDL equals 1 unit of the given currency. e.g. { MDL: 1, USD: 18.2, EUR: 19.5 } */
  perUnitMDL: Record<CurrencyCode, number>;
  fetchedAt: string | null;
}

/** USD/EUR → MDL rates ("1 X = N MDL") on one day, e.g. the salary conversion date. */
export interface DayRates {
  USD: number;
  EUR: number;
  /** True when the user typed the rate instead of it coming from the rate service. */
  manual?: boolean;
}

export interface AppData {
  /**
   * Salary in MDL, derived from salaryAmount/salaryCurrency at the salary rate (see
   * src/utils/salary.ts). Everything else (totals, %, CSV amount_mdl) reads this field.
   */
  salary: number;
  /** Salary as the employer pays it, in salaryCurrency. Fixed: it doesn't move with rates. */
  salaryAmount: number;
  salaryCurrency: CurrencyCode;
  /** Rates by date (YYYY-MM-DD), cached so each salary conversion date is fetched once. */
  salaryRates: Record<string, DayRates>;
  expenses: Expense[];
  categories: Category[];
  activeCurrency: CurrencyCode;
  exchangeRates: ExchangeRates;
}
