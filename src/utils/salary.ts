import { CurrencyCode, DayRates, ExchangeRates } from '../types';

/**
 * A salary paid in a foreign currency is converted to MDL at the rate of the 5th of the
 * following month: November's salary uses the rate of 5 December.
 */
export const SALARY_RATE_DAY = 5;

/** Keep this many dates in AppData.salaryRates; older ones are dropped. */
const MAX_CACHED_DATES = 24;

const pad = (n: number) => String(n).padStart(2, '0');
const isoDate = (y: number, m0: number, d: number) => {
  const dt = new Date(y, m0, d);
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
};

/** Conversion date for the salary of a month ("2026-11" → "2026-12-05"). */
export function salaryRateDateFor(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return isoDate(y, m, SALARY_RATE_DAY); // m is 1-based, so as a 0-based month it's the next one
}

/**
 * The latest salary whose conversion date has passed, in local time: on 9 Dec it's November's
 * (5 Dec rate), on 3 Dec it's still October's (5 Nov rate), since the 5 Dec rate isn't known yet.
 */
export function currentSalaryMonth(today = new Date()): string {
  const back = today.getDate() >= SALARY_RATE_DAY ? 1 : 2;
  const dt = new Date(today.getFullYear(), today.getMonth() - back, 1);
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}`;
}

/** "2026-12-05" → "5 Dec 2026" in the browser's locale. */
export function formatRateDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "2026-11" → "November 2026". */
export function formatMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

/**
 * MDL per 1 unit of `currency` for the salary: the rate on `date` if we have it, otherwise
 * today's rate as a stand-in (`exact: false`) until the dated one can be fetched.
 */
export function salaryRate(
  currency: CurrencyCode,
  date: string,
  salaryRates: Record<string, DayRates>,
  fallback: ExchangeRates,
): { rate: number; exact: boolean } {
  if (currency === 'MDL') return { rate: 1, exact: true };
  const day = salaryRates[date];
  if (day) return { rate: day[currency], exact: true };
  return { rate: fallback.perUnitMDL[currency], exact: false };
}

export function salaryToMDL(
  amount: number,
  currency: CurrencyCode,
  date: string,
  salaryRates: Record<string, DayRates>,
  fallback: ExchangeRates,
): number {
  return amount * salaryRate(currency, date, salaryRates, fallback).rate;
}

/** Add one date's rates to the cache, dropping the oldest dates beyond MAX_CACHED_DATES. */
export function withDayRates(
  cache: Record<string, DayRates>,
  date: string,
  rates: DayRates,
): Record<string, DayRates> {
  const next = { ...cache, [date]: rates };
  const dates = Object.keys(next).sort();
  for (const old of dates.slice(0, Math.max(0, dates.length - MAX_CACHED_DATES))) delete next[old];
  return next;
}
