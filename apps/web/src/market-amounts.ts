// The Commercial overview by market (D-69): the amounts of the stores of a country added up, and how far the money has
// come. Amounts are the EUR strings of the API; confirmed records only.
import type { CommercialPortfolioRow } from './api.ts';

type Amounts = Pick<CommercialPortfolioRow, 'quoteEur' | 'poEur' | 'invoicedEur' | 'paidEur'>;
export interface Totals {
  readonly quoted: number;
  readonly ordered: number;
  readonly invoiced: number;
  readonly paid: number;
}

const cents = (eur: string) => Math.round(Number(eur) * 100);

export function totalsOf(rows: readonly Amounts[]): Totals {
  const sum = (key: keyof Amounts) => rows.reduce((n, r) => n + cents(r[key]), 0) / 100;
  return {
    quoted: sum('quoteEur'),
    ordered: sum('poEur'),
    invoiced: sum('invoicedEur'),
    paid: sum('paidEur'),
  };
}

/** Each part once: paid, invoiced and not paid, ordered and not invoiced, quoted without a PO. Never below zero. */
export function stepsOf(t: Totals) {
  const over = (a: number, b: number) => Math.max(0, Math.round((a - b) * 100) / 100);
  const ordered = Math.max(t.ordered, t.invoiced);
  return {
    paid: t.paid,
    invoiced: over(t.invoiced, t.paid),
    ordered: over(ordered, Math.max(t.invoiced, t.paid)),
    quoted: over(t.quoted, Math.max(ordered, t.paid)),
  };
}

export const byMarket = <T extends { readonly countryCode: string }>(rows: readonly T[]) => {
  const markets = new Map<string, T[]>();
  for (const r of rows) markets.set(r.countryCode, [...(markets.get(r.countryCode) ?? []), r]);
  return markets;
};
