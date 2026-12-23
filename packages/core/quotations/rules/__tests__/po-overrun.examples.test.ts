// R41 (domain/rules.md §41, D-62) — examples.
import { describe, expect, it } from 'vitest';
import { poOverrun } from '../po-overrun.ts';

const store = (amount: string | null, quotes: [string, string, string?][] = []) => ({
  calculated: amount === null ? null : { amount, currency: 'EUR' },
  quotations: quotes.map(([number, total, currency]) => ({ number, total, currency: currency ?? 'EUR' })),
});

describe('R41 PO exceeded', () => {
  it('flags a calculated sum above the PO', () => {
    expect(poOverrun({ poAmount: '1000', currency: 'EUR', stores: [store('600'), store('400.01')] })).toEqual(
      {
        calculated: '1000.01',
        quoted: null,
        over: true,
      },
    );
  });
  it('counts a quotation covering several stores once', () => {
    const r = poOverrun({
      poAmount: '1000',
      currency: 'EUR',
      stores: [store(null, [['Q-1', '900']]), store(null, [['Q-1', '900']])],
    });
    expect(r).toEqual({ calculated: null, quoted: '900.00', over: false });
  });
  it('does not compare the total of a quotation that also covers stores outside the PO (D-78)', () => {
    const quotations = [{ number: 'Q-1', total: '900', currency: 'EUR', wider: true }];
    const r = poOverrun({ poAmount: '500', currency: 'EUR', stores: [{ calculated: null, quotations }] });
    expect(r).toEqual({ calculated: null, quoted: null, over: false });
  });
  it('does not compare amounts in another currency', () => {
    const r = poOverrun({ poAmount: '10', currency: 'EUR', stores: [store(null, [['Q-1', '900', 'GBP']])] });
    expect(r.over).toBe(false);
  });
  it('equal to the PO is not over', () => {
    expect(
      poOverrun({ poAmount: '1000', currency: 'EUR', stores: [store('1000', [['Q', '1000']])] }).over,
    ).toBe(false);
  });
});
