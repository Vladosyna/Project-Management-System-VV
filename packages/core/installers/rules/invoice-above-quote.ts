// R42 (domain/rules.md §42, D-66) — evaluator; its level is in ./invoice-above-quote.config.ts. Decides; never throws.
import { invoiceAboveQuoteRule as rule } from './invoice-above-quote.config.ts';

/** True when the invoiced share of a store is above its quoted share. No quote for the store counts as 0. */
export function invoiceAboveQuote(input: { quotedCents: bigint | null; invoicedCents: bigint }): boolean {
  return input.invoicedCents > (input.quotedCents ?? 0n) + BigInt(rule.toleranceCents);
}
