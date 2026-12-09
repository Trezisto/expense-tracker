import { CurrencyCode, ExchangeRates, CURRENCY_SYMBOLS } from '../types';

/** Free API — no key required, updates daily. Base = MDL. */
const ER_API = 'https://open.er-api.com/v6/latest/MDL';
const STALE_MS = 24 * 60 * 60 * 1000; // 24 h

/**
 * Fetch live USD/EUR rates. Returns perUnitMDL values.
 * (open.er-api gives rates as "1 MDL = X foreign" → invert to get "1 foreign = Y MDL")
 */
export async function fetchLiveRates(): Promise<{ USD: number; EUR: number }> {
  const res = await fetch(ER_API);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  if (json.result !== 'success') throw new Error('API returned error');
  const usd = Number(json.rates?.USD);
  const eur = Number(json.rates?.EUR);
  if (!(usd > 0 && Number.isFinite(usd)) || !(eur > 0 && Number.isFinite(eur))) {
    throw new Error('API response is missing USD or EUR');
  }
  // round to 4 decimal places for display clarity
  return {
    USD: Math.round((1 / usd) * 10000) / 10000,
    EUR: Math.round((1 / eur) * 10000) / 10000,
  };
}

/**
 * Rates for one past date, from the free fawazahmed0 currency-api (daily snapshots, no key,
 * CORS-enabled), with its Cloudflare mirror as a fallback. Returns perUnitMDL values.
 */
export async function fetchRatesOn(date: string): Promise<{ USD: number; EUR: number }> {
  const urls = [
    `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${date}/v1/currencies/mdl.min.json`,
    `https://${date}.currency-api.pages.dev/v1/currencies/mdl.min.json`,
  ];
  let lastErr: unknown = null;
  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      // Rates are "1 MDL = X foreign" → invert to "1 foreign = Y MDL".
      const usd = Number(json?.mdl?.usd);
      const eur = Number(json?.mdl?.eur);
      if (!(usd > 0 && Number.isFinite(usd)) || !(eur > 0 && Number.isFinite(eur))) {
        throw new Error('Response is missing USD or EUR');
      }
      return {
        USD: Math.round((1 / usd) * 10000) / 10000,
        EUR: Math.round((1 / eur) * 10000) / 10000,
      };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Could not fetch rates');
}

export function isStale(fetchedAt: string | null): boolean {
  if (!fetchedAt) return true;
  return Date.now() - new Date(fetchedAt).getTime() > STALE_MS;
}

/** Convert an amount stored in MDL to the display currency. */
export function mdlToDisplay(
  amountMDL: number,
  currency: CurrencyCode,
  rates: ExchangeRates
): number {
  if (currency === 'MDL') return amountMDL;
  return amountMDL / rates.perUnitMDL[currency];
}

/** Convert an amount entered in the display currency back to MDL for storage. */
export function displayToMDL(
  amount: number,
  currency: CurrencyCode,
  rates: ExchangeRates
): number {
  if (currency === 'MDL') return amount;
  return amount * rates.perUnitMDL[currency];
}

/** Format an MDL amount into a display string in the chosen currency. */
export function formatAmt(
  amountMDL: number,
  currency: CurrencyCode,
  rates: ExchangeRates,
  fractionDigits = 2
): string {
  const display = mdlToDisplay(amountMDL, currency, rates);
  const sym = CURRENCY_SYMBOLS[currency];
  const num = Math.abs(display).toLocaleString(undefined, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
  // Sign goes in front of the symbol ("-$50.00"), and only if the rounded value isn't zero.
  const sign = display < 0 && Number(num.replace(/[^0-9]/g, '')) !== 0 ? '-' : '';
  return currency === 'MDL' ? `${sign}${num} ${sym}` : `${sign}${sym}${num}`;
}
