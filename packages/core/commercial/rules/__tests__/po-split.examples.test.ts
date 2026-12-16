// D-44 (3), D-62 — a batch PO split by our amount per store. Invented figures only.
import { describe, expect, it } from 'vitest';
import { splitPo, type SplitStore } from '../po-split.ts';

const calc = (siteId: string, amount: string, currency = 'EUR'): SplitStore => ({
  siteId,
  calculated: { amount, currency },
  quotations: [],
});

describe('splitPo', () => {
  it('splits in proportion to the calculated amounts, to the cent', () => {
    const out = splitPo({
      eurCents: 100000n,
      currency: 'EUR',
      stores: [calc('a', '300.00'), calc('b', '100.00')],
    });
    expect(out).toEqual(
      new Map([
        ['a', 75000n],
        ['b', 25000n],
      ]),
    );
  });

  it('gives the rest of the cents to the largest share, so the total stays exact', () => {
    const out = splitPo({
      eurCents: 100n,
      currency: 'EUR',
      stores: [calc('a', '1.00'), calc('b', '1.00'), calc('c', '2.00')],
    });
    expect(out).toEqual(
      new Map([
        ['a', 25n],
        ['b', 25n],
        ['c', 50n],
      ]),
    );
    const odd = splitPo({
      eurCents: 100n,
      currency: 'EUR',
      stores: [calc('a', '1'), calc('b', '1'), calc('c', '1')],
    });
    expect([...(odd?.values() ?? [])].reduce((x, y) => x + y, 0n)).toBe(100n);
  });

  it("uses a store's own sent quotation first; one shared by several stores is not a store's weight", () => {
    const own: SplitStore = {
      siteId: 'a',
      calculated: { amount: '100.00', currency: 'EUR' },
      quotations: [{ number: 'Q-1', total: '300.00', currency: 'EUR' }],
    };
    const shared = (siteId: string): SplitStore => ({
      siteId,
      calculated: { amount: '100.00', currency: 'EUR' },
      quotations: [{ number: 'Q-2', total: '999.00', currency: 'EUR' }],
    });
    const out = splitPo({ eurCents: 500n, currency: 'EUR', stores: [own, shared('b'), shared('c')] });
    expect(out).toEqual(
      new Map([
        ['a', 300n],
        ['b', 100n],
        ['c', 100n],
      ]),
    );
  });

  it('does not split when a store has no amount in the PO currency', () => {
    expect(
      splitPo({ eurCents: 100n, currency: 'EUR', stores: [calc('a', '1'), calc('b', '1', 'GBP')] }),
    ).toBeNull();
    const none: SplitStore = { siteId: 'b', calculated: null, quotations: [] };
    expect(splitPo({ eurCents: 100n, currency: 'EUR', stores: [calc('a', '1'), none] })).toBeNull();
  });
});
