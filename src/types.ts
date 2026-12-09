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
  /**
   * Month of the first payment, "YYYY-MM". Recurring expenses are paid again every `months`
   * months after it and count towards every month from it on. Unset means "always, billing
   * month unknown" (data from before month views existed).
   */
  startMonth?: string;
  /** Paid once and spread over `months` months, then gone (no renewal). Default false. */
  oneOff?: boolean;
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

export interface AppData {
  salary: number;          // stored in MDL
  expenses: Expense[];
  categories: Category[];
  activeCurrency: CurrencyCode;
  exchangeRates: ExchangeRates;
}
