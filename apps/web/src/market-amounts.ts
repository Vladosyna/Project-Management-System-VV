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

/**
 * Each euro once, at the furthest step it has reached: paid, invoiced and not paid, ordered and not invoiced, quoted
 * without a PO. Taken store by store: an order without a quotation in one store must not hide a quotation without an
 * order in another. `total` is always the sum of the four parts, so the headline and the bar cannot differ.
 */
export function stepsOf(rows: readonly Amounts[]) {
  const parts = { paid: 0, invoiced: 0, ordered: 0, quoted: 0 };
  for (const r of rows) {
    let reached = 0;
    for (const [part, eur] of [
      ['paid', r.paidEur],
      ['invoiced', r.invoicedEur],
      ['ordered', r.poEur],
      ['quoted', r.quoteEur],
    ] as const) {
      parts[part] += Math.max(0, cents(eur) - reached);
      reached = Math.max(reached, cents(eur));
    }
  }
  return {
    paid: parts.paid / 100,
    invoiced: parts.invoiced / 100,
    ordered: parts.ordered / 100,
    quoted: parts.quoted / 100,
    total: (parts.paid + parts.invoiced + parts.ordered + parts.quoted) / 100,
  };
}

export const byMarket = <T extends { readonly countryCode: string }>(rows: readonly T[]) => {
  const markets = new Map<string, T[]>();
  for (const r of rows) markets.set(r.countryCode, [...(markets.get(r.countryCode) ?? []), r]);
  return markets;
};
