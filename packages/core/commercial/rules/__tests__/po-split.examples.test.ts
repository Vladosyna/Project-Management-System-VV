// D-44 (3), D-62 — a PO split by our quotation per store (Vlad, 16 Dec). Invented figures only.
import { describe, expect, it } from 'vitest';
import { splitBatch, splitPo, type SplitStore } from '../po-split.ts';

const own = (siteId: string, number: string, total: string, currency = 'EUR'): SplitStore => ({
  siteId,
  calculated: null,
  quotations: [{ number, total, currency }],
});
const shared = (siteId: string, amount: string | null): SplitStore => ({
  siteId,
  calculated: amount === null ? null : { amount, currency: 'EUR' },
  quotations: [{ number: 'Q-S', total: '400.00', currency: 'EUR' }],
});
const none = (siteId: string): SplitStore => ({
  siteId,
  calculated: { amount: '1.00', currency: 'EUR' },
  quotations: [],
});
const po = (amount: string, stores: SplitStore[]) =>
  splitPo({ eurCents: cents(amount), amount, currency: 'EUR', stores });
const cents = (v: string) => BigInt(Math.round(Number(v) * 100));

describe('splitPo', () => {
  it('splits by each store’s own quotation, to the cent; a matching PO reports nothing', () => {
    const out = po('400.00', [own('a', 'Q-1', '300.00'), own('b', 'Q-2', '100.00')]);
    expect(out.shares).toEqual(
      new Map([
        ['a', 30000n],
        ['b', 10000n],
      ]),
    );
    expect(out).toMatchObject({ noQuote: [], quoted: null });
  });

  it('a quotation shared by several stores is counted once and split by their calculated amounts', () => {
    const out = po('400.00', [shared('a', '300.00'), shared('b', '100.00')]);
    expect(out.shares).toEqual(
      new Map([
        ['a', 30000n],
        ['b', 10000n],
      ]),
    );
    expect(out.quoted).toBeNull();
  });

  it('a store without a quotation is reported and gets nothing; the PO is split over the others', () => {
    const out = po('400.00', [own('a', 'Q-1', '300.00'), own('b', 'Q-2', '100.00'), none('c')]);
    expect(out.shares).toEqual(
      new Map([
        ['a', 30000n],
        ['b', 10000n],
      ]),
    );
    expect(out.noQuote).toEqual(['c']);
  });

  it('a store linked to a shared quotation always gets a share, calculated amount or not (Vlad, 22 Dec)', () => {
    const two = po('400.00', [shared('a', '300.00'), shared('b', null)]);
    expect([...two.shares.values()]).toEqual([20000n, 20000n]);
    expect(two.noQuote).toEqual([]);
    const three = po('600.00', [own('a', 'Q-1', '200.00'), shared('b', null), shared('c', null)]);
    expect([...three.shares.values()]).toEqual([20000n, 20000n, 20000n]);
    expect(three).toMatchObject({ noQuote: [], quoted: null });
  });

  it('reports our quotations when their sum differs from the PO, either way', () => {
    expect(po('500.00', [own('a', 'Q-1', '300.00'), own('b', 'Q-2', '100.00')]).quoted).toBe('400.00');
    expect(po('300.00', [own('a', 'Q-1', '300.00'), own('b', 'Q-2', '100.00')]).quoted).toBe('400.00');
  });

  it('keeps cents exact; a quotation in another currency is not ours to use', () => {
    const odd = po('1.00', [own('a', 'Q-1', '1'), own('b', 'Q-2', '1'), own('c', 'Q-3', '1')]);
    expect([...odd.shares.values()].reduce((x, y) => x + y, 0n)).toBe(100n);
    const gbp = po('1.00', [own('a', 'Q-1', '1', 'GBP')]);
    expect(gbp).toMatchObject({ noQuote: ['a'], quoted: null });
    expect(gbp.equal).toBe(true);
  });
});

describe('no amounts of ours, and quotations / invoices over several stores (Vlad, 22 Dec)', () => {
  const batch = (kind: string, stores: SplitStore[]) =>
    splitBatch(kind, { eurCents: 10000n, amount: '100.00', currency: 'EUR', stores });

  it('a PO without any quotation is split equally, the rest to the first store, and reported', () => {
    const out = po('100.00', [none('a'), none('b'), none('c')]);
    expect([...out.shares.values()]).toEqual([3334n, 3333n, 3333n]);
    expect(out).toMatchObject({ equal: true, noQuote: ['a', 'b', 'c'] });
  });

  it('a quotation is split by the calculated amounts, equally when a store has none', () => {
    const by = batch('client_quote', [shared('a', '30.00'), shared('b', '10.00')]);
    expect([...by.shares.values()]).toEqual([7500n, 2500n]);
    const equal = batch('client_quote', [shared('a', '30.00'), shared('b', null)]);
    expect([...equal.shares.values()]).toEqual([5000n, 5000n]);
  });

  it('an invoice is split by our quotations, equally when a store has none', () => {
    const by = batch('client_invoice', [own('a', 'Q-1', '30.00'), own('b', 'Q-2', '10.00')]);
    expect([...by.shares.values()]).toEqual([7500n, 2500n]);
    const equal = batch('client_invoice', [own('a', 'Q-1', '30.00'), none('b')]);
    expect([...equal.shares.values()]).toEqual([5000n, 5000n]);
  });
});
