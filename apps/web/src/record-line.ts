// What a person must see before a click records a document: its name in words, the stores, the amount and, for a client
// invoice, whether the client's order still covers it. Amounts are the EUR of the API.
import type { SourceIcon } from '@ocs/ui';
import type { MessageKey } from '@ocs/i18n';
import type { CommercialPortfolioRow, Confirmation } from './api.ts';

type Details = NonNullable<Confirmation['details']>;
const cents = (eur: string) => Math.round(Number(eur) * 100);

/** The group a line stands in: a client invoice and a client PO are two kinds of document. */
export const kindKey = (r: Confirmation): MessageKey =>
  (r.kind === 'commercial' && r.details
    ? `commercial.kind.${r.details.what}`
    : `proposals.kind.${r.kind}`) as MessageKey;

const MONEY = ['client_quote', 'client_po', 'client_invoice', 'price_list', 'quote', 'invoice'];
/** A document about money came without its amount: a person must not confirm it unseen. */
export const amountMissing = (d: Details) => MONEY.includes(d.what) && d.money === null;

/** The EUR of the lines that have one; null when none has. A declared customs value is not money to pay. */
export function sumEur(rows: readonly Confirmation[]): number | null {
  const all = rows.flatMap((r) => (r.details?.money?.eur ? [cents(r.details.money.eur)] : []));
  return all.length === 0 ? null : all.reduce((a, b) => a + b, 0) / 100;
}

export type PoCheck =
  | { readonly state: 'none' }
  | { readonly state: 'ok' | 'over'; readonly ordered: number; readonly over: number };

/** A client invoice against the orders of its stores, with what was invoiced before; null when it cannot be said. */
export function poCheck(r: Confirmation, stores: readonly CommercialPortfolioRow[]): PoCheck | null {
  const d = r.details;
  // A paid invoice is the one issued before, entered again: it would count twice.
  if (d?.what !== 'client_invoice' || d.status === 'paid' || !d.money?.eur) return null;
  const mine = stores.filter((s) => d.siteIds.includes(s.siteId));
  if (mine.length < d.siteIds.length || mine.some((s) => s.noFacts)) return null;
  if (mine.every((s) => s.poCount === 0)) return { state: 'none' };
  const sum = (of: (s: CommercialPortfolioRow) => string) => mine.reduce((n, s) => n + cents(of(s)), 0);
  const ordered = sum((s) => s.poEur);
  const over = sum((s) => s.invoicedEur) + cents(d.money.eur) - ordered;
  // The shares of a batch are rounded per store.
  return over > mine.length
    ? { state: 'over', ordered: ordered / 100, over: over / 100 }
    : { state: 'ok', ordered: ordered / 100, over: 0 };
}

export const sourceKind = (ref: string): SourceIcon =>
  /@|^message\b/i.test(ref) ? 'mail' : /\.(pdf|xlsx?|docx?|csv|png|jpe?g)\b/i.test(ref) ? 'file' : 'person';
