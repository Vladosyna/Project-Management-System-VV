// D-66 (2) and R42 — examples: a store's share, common lines split equally, cents exact. Invented figures only.
import { describe, expect, it } from 'vitest';
import { documentShares, fmtCents } from '../../../commercial/index.ts';
import { invoiceAboveQuote } from '../invoice-above-quote.ts';

const shares = (ids: string[], lines: { siteId: string | null; amount: string }[]) =>
  Object.fromEntries([...documentShares(ids, lines)].map(([k, v]) => [k, fmtCents(v)]));

describe('documentShares (D-66 (2))', () => {
  it("a store's own lines plus the common lines split equally", () => {
    expect(
      shares(
        ['a', 'b'],
        [
          { siteId: 'a', amount: '300.00' },
          { siteId: 'b', amount: '100.00' },
          { siteId: null, amount: '50.00' },
        ],
      ),
    ).toEqual({ a: '325.00', b: '125.00' });
  });

  it('the rest of the cents goes to the first store, so the total stays exact', () => {
    expect(shares(['a', 'b', 'c'], [{ siteId: null, amount: '100.00' }])).toEqual({
      a: '33.34',
      b: '33.33',
      c: '33.33',
    });
  });

  it('a deduction lowers the share; a store with no lines still gets its part of the common ones', () => {
    expect(
      shares(
        ['a', 'b'],
        [
          { siteId: 'a', amount: '200.00' },
          { siteId: 'a', amount: '-20.00' },
          { siteId: null, amount: '10.00' },
        ],
      ),
    ).toEqual({ a: '185.00', b: '5.00' });
  });

  it('refuses a line for a store the document does not cover', () => {
    expect(() => documentShares(['a'], [{ siteId: 'x', amount: '1.00' }])).toThrow('does not cover');
  });
});

describe('R42 invoiceAboveQuote', () => {
  it('fires only above the quoted share; equal is fine; no quote counts as zero', () => {
    expect(invoiceAboveQuote({ quotedCents: 10000n, invoicedCents: 10000n })).toBe(false);
    expect(invoiceAboveQuote({ quotedCents: 10000n, invoicedCents: 10001n })).toBe(true);
    expect(invoiceAboveQuote({ quotedCents: null, invoicedCents: 1n })).toBe(true);
    expect(invoiceAboveQuote({ quotedCents: 10000n, invoicedCents: 9000n })).toBe(false);
  });
});
