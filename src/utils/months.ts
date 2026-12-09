import { Expense } from '../types';

/** A calendar month as "YYYY-MM". */
export type MonthKey = string;

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** The value if it is a valid "YYYY-MM", otherwise undefined. */
export function cleanMonthKey(v: unknown): MonthKey | undefined {
  return typeof v === 'string' && MONTH_RE.test(v.trim()) ? v.trim() : undefined;
}

export function monthOf(date: Date): MonthKey {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function currentMonth(): MonthKey {
  return monthOf(new Date());
}

function toIndex(m: MonthKey): number {
  const [y, mo] = m.split('-').map(Number);
  return y * 12 + (mo - 1);
}

function fromIndex(i: number): MonthKey {
  const y = Math.floor(i / 12);
  return `${y}-${String((i % 12) + 1).padStart(2, '0')}`;
}

export function addMonths(m: MonthKey, n: number): MonthKey {
  return fromIndex(toIndex(m) + n);
}

/** Whole months from `a` to `b` (positive when b is later). */
export function monthsBetween(a: MonthKey, b: MonthKey): number {
  return toIndex(b) - toIndex(a);
}

/** "December 2026", or "Dec 2026" when short. */
export function formatMonth(m: MonthKey, short = false): string {
  const [y, mo] = m.split('-').map(Number);
  return new Date(y, mo - 1, 1).toLocaleDateString('en-GB', { month: short ? 'short' : 'long', year: 'numeric' });
}

/**
 * Whether the expense counts towards month `m`. Expenses with no start month count in every
 * month. Recurring ones count from their start month on; one-off ones only for their `months`.
 */
export function isActiveIn(e: Expense, m: MonthKey): boolean {
  if (!e.startMonth) return true;
  const d = monthsBetween(e.startMonth, m);
  if (d < 0) return false;
  return e.oneOff ? d < e.months : true;
}

/**
 * Whether the full amount is actually paid in month `m`: every `months` months from the start
 * month (once, for one-off expenses). Returns null when that can't be known because a
 * multi-month expense has no start month.
 */
export function isDueIn(e: Expense, m: MonthKey): boolean | null {
  if (!e.startMonth) return e.months === 1 && !e.oneOff ? true : null;
  const d = monthsBetween(e.startMonth, m);
  if (d < 0) return false;
  if (e.oneOff) return d === 0;
  return d % e.months === 0;
}

/** The first month at or after `from` in which the expense is paid, or null if never/unknown. */
export function nextDueMonth(e: Expense, from: MonthKey): MonthKey | null {
  if (!e.startMonth) return null;
  const d = monthsBetween(e.startMonth, from);
  if (d <= 0) return e.startMonth;
  if (e.oneOff) return null;
  const steps = Math.ceil(d / e.months);
  return addMonths(e.startMonth, steps * e.months);
}

/** Short schedule note shown under an expense's name in month `m`, or null when there's nothing to say. */
export function scheduleCaption(e: Expense, m: MonthKey): string | null {
  if (!e.startMonth) return e.months > 1 ? 'Payment month not set' : null;
  if (e.oneOff) return `One-off, paid ${formatMonth(e.startMonth, true)}`;
  if (e.months === 1) return null;
  if (isDueIn(e, m)) return `Paid in ${formatMonth(m, true)}`;
  const next = nextDueMonth(e, m);
  return next ? `Next payment ${formatMonth(next, true)}` : null;
}
