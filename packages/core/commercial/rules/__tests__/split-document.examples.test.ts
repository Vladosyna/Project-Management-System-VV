// D-78 (Vlad, 23 Dec) — a client document over several stores is divided by their sensors and work, never equally.
// Invented figures only.
import { describe, expect, it } from 'vitest';
import { splitDocument, type SplitStore } from '../split-document.ts';

const cents = (v: string) => BigInt(Math.round(Number(v) * 100));
type Quote = SplitStore['quotations'][number];
const q = (number: string, total: string, more: Partial<Quote> = {}): Quote => ({
  number,
  total,
  currency: 'EUR',
  wider: false,
  ...more,
});
const store = (
  siteId: string,
  amount: string | null,
  more: { work?: number; currency?: string; quotations?: Quote[] } = {},
): SplitStore => ({
  siteId,
  calculated: amount === null ? null : { amount, currency: more.currency ?? 'EUR' },
  work: more.work ?? null,
  quotations: more.quotations ?? [],
});
const split = (kind: string, amount: string, stores: SplitStore[]) => {
  const out = splitDocument({ kind, eurCents: cents(amount), amount, currency: 'EUR', stores });
  return { shares: Object.fromEntries(out.shares), noFacts: out.noFacts };
};

describe('splitDocument', () => {
  it.each(['client_quote', 'client_po', 'client_invoice'])(
    '%s: divided by the calculated amounts',
    (kind) => {
      expect(split(kind, '400.00', [store('a', '300.00'), store('b', '100.00')])).toEqual({
        shares: { a: 30000n, b: 10000n },
        noFacts: [],
      });
    },
  );

  it('a larger PO is divided in the same proportion', () => {
    const out = split('client_po', '800.00', [store('a', '300.00'), store('b', '100.00')]);
    expect(out.shares).toEqual({ a: 60000n, b: 20000n });
  });

  it('the proportion also holds when our amounts are in another currency', () => {
    const gbp = { currency: 'GBP' };
    const out = split('client_quote', '100.00', [store('a', '30', gbp), store('b', '10', gbp)]);
    expect(out.shares).toEqual({ a: 7500n, b: 2500n });
  });

  it('without prices: by the work', () => {
    const out = split('client_quote', '100.00', [
      store('a', '50.00', { work: 12 }),
      store('b', null, { work: 4 }),
    ]);
    expect(out).toEqual({ shares: { a: 7500n, b: 2500n }, noFacts: [] });
  });

  it('a store without sensors and work has no share; the others carry their own amounts, not the rest', () => {
    const stores = [store('a', '300.00'), store('b', '200.00'), store('c', null)];
    expect(split('client_quote', '900.00', stores)).toEqual({
      shares: { a: 30000n, b: 20000n },
      noFacts: ['c'],
    });
    // Never more than the document.
    expect(split('client_po', '100.00', stores).shares).toEqual({ a: 6000n, b: 4000n });
  });

  it('no facts at all: no shares, nothing is guessed', () => {
    expect(split('client_po', '100.00', [store('a', null), store('b', '0.00')])).toEqual({
      shares: {},
      noFacts: ['a', 'b'],
    });
  });

  it('a PO uses the quotation issued for one store alone; a shared or wider one says nothing about the store', () => {
    const own = [
      store('a', null, { quotations: [q('Q-1', '300.00')] }),
      store('b', null, { quotations: [q('Q-2', '100.00')] }),
    ];
    expect(split('client_po', '400.00', own).shares).toEqual({ a: 30000n, b: 10000n });
    expect(split('client_quote', '400.00', own).noFacts).toEqual(['a', 'b']);
    const shared = ['a', 'b'].map((id) => store(id, null, { quotations: [q('Q-S', '400.00')] }));
    expect(split('client_po', '400.00', shared).noFacts).toEqual(['a', 'b']);
    const wider = [
      store('a', null, { quotations: [q('Q-W', '1.00', { wider: true })] }),
      store('b', '100.00'),
    ];
    expect(split('client_po', '400.00', wider).noFacts).toEqual(['a']);
  });

  it('keeps cents exact, the rest on the largest share; one store carries the whole document', () => {
    const odd = split('client_po', '1.00', [store('a', '1'), store('b', '1'), store('c', '1')]);
    expect(odd.shares).toEqual({ a: 34n, b: 33n, c: 33n });
    expect(split('client_po', '5.00', [store('a', null)])).toEqual({ shares: { a: 500n }, noFacts: [] });
  });
});
