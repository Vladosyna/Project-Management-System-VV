// E12 AC7 (D-56 (1)) — evaluator. Reads only ./invoice-tolerance.config.ts. Decides; never throws.
import { invoiceToleranceRule } from './invoice-tolerance.config.ts';

/** Cents, so 528.00 against 480.00 is exactly +10 % without floating-point drift. */
const cents = (eur: string) => Math.round(Number(eur) * 100);

/**
 * The invoice against the approved quote, both in EUR: within when it is at most the tolerance above; otherwise the
 * reason states the approved amount, the invoiced amount and the difference in percent, for the dispute note.
 */
export function invoiceWithinQuote(invoiceEur: string, quoteEur: string) {
  const inv = cents(invoiceEur);
  const quote = cents(quoteEur);
  if (inv * 100 <= quote * (100 + invoiceToleranceRule.tolerancePercent)) return { within: true as const };
  const limit = invoiceToleranceRule.tolerancePercent;
  return {
    within: false as const,
    reason: `invoiced ${invoiceEur} EUR against the approved ${quoteEur} EUR (${percentAbove(inv, quote)}; at most +${String(limit)} %)`,
  };
}

/**
 * The difference in percent with two decimals: rounded as usual, but never shown at or below the limit for an invoice
 * that is above it — 528.02 against 480.00 (+10.004 %) shows +10.01 %, not +10.00 % (review of PR 254).
 */
function percentAbove(inv: number, quote: number) {
  if (quote === 0) return '∞';
  const exact = ((inv - quote) * 10000) / quote; // hundredths of a percent
  const rounded = Math.round(exact);
  const shown = rounded > invoiceToleranceRule.tolerancePercent * 100 ? rounded : Math.ceil(exact);
  return `+${(shown / 100).toFixed(2)} %`;
}
