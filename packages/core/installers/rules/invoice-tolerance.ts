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
  const percent = quote === 0 ? '∞' : `+${((inv / quote - 1) * 100).toFixed(2)} %`;
  return {
    within: false as const,
    reason: `invoiced ${invoiceEur} EUR against the approved ${quoteEur} EUR (${percent}; at most +${String(invoiceToleranceRule.tolerancePercent)} %)`,
  };
}
