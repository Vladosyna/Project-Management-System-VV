// E12 AC7 (D-56 (1)) — examples: input → expected decision, with Vlad's boundary: exactly +10 % passes, +10.01 % is
// refused — ocs-sop-rule §3. Amounts in EUR.
import { describe, expect, it } from 'vitest';
import { invoiceWithinQuote } from '../invoice-tolerance.ts';
import { invoiceToleranceRule } from '../invoice-tolerance.config.ts';

const examples = [
  { name: 'below the quote', invoice: '450.00', quote: '480.00', within: true },
  { name: 'equal to the quote', invoice: '480.00', quote: '480.00', within: true },
  { name: 'exactly +10 % (boundary)', invoice: '528.00', quote: '480.00', within: true },
  { name: '+10.01 % (boundary)', invoice: '528.05', quote: '480.00', within: false },
  { name: 'a free quote, any invoice above it', invoice: '0.01', quote: '0.00', within: false },
] as const;

describe(`${invoiceToleranceRule.cite} invoice within the approved quote`, () => {
  it.each(examples)('$name → within $within', ({ invoice, quote, within }) => {
    expect(invoiceWithinQuote(invoice, quote).within).toBe(within);
  });

  it('never shows an invoice above the limit at the limit: +10.004 % reads +10.01 % (review of PR 254)', () => {
    expect(invoiceWithinQuote('528.02', '480.00')).toEqual({
      within: false,
      reason: 'invoiced 528.02 EUR against the approved 480.00 EUR (+10.01 %; at most +10 %)',
    });
  });

  it('states the approved amount, the invoiced amount and the difference in percent', () => {
    expect(invoiceWithinQuote('600.00', '480.00')).toEqual({
      within: false,
      reason: 'invoiced 600.00 EUR against the approved 480.00 EUR (+25.00 %; at most +10 %)',
    });
  });
});
