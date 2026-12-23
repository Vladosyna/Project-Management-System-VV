// D-63 (Vlad, 8 Dec): per-PO check on a store's Commercial tab — sums against the PO, and the as-installed devices.
import { describe, expect, it } from 'vitest';
import type { StoreAmount } from '../api.ts';
import { calculatedSum, parseDevices, quotedSum } from '../pages/site-po-check.tsx';

const calc = (amount: string, currency = 'EUR') => ({
  amount,
  currency,
  sensors: 2,
  scope: 'full' as const,
  basis: 'standard' as const,
  pricingReason: null,
  missingPrices: [],
});
const store = (
  siteId: string,
  calculated: StoreAmount['calculated'],
  quotations: StoreAmount['quotations'] = [],
): StoreAmount => ({ siteId, calculated, missing: calculated ? null : 'plan', quotations });
const q = (number: string, total: string, currency = 'EUR') => ({
  number,
  part: 'all',
  currency,
  total,
  wider: false,
});

describe('PO check sums', () => {
  it('adds the calculated amounts of the stores, in cents', () => {
    expect(calculatedSum([store('a', calc('100.10')), store('b', calc('0.20'))], 'EUR')).toBe('100.30');
  });

  it('gives no calculated sum when a store cannot be calculated or is in another currency', () => {
    expect(calculatedSum([store('a', calc('1')), store('b', null)], 'EUR')).toBeNull();
    expect(calculatedSum([store('a', calc('1', 'GBP'))], 'EUR')).toBeNull();
  });

  it('counts a quotation covering several stores once', () => {
    const batch = q('Q-1', '500.00');
    expect(quotedSum([store('a', null, [batch]), store('b', null, [batch, q('Q-2', '20.50')])], 'EUR')).toBe(
      '520.50',
    );
  });

  it('gives no quoted sum without quotations or with one in another currency', () => {
    expect(quotedSum([store('a', null)], 'EUR')).toBeNull();
    expect(quotedSum([store('a', null, [q('Q-1', '1', 'GBP')])], 'EUR')).toBeNull();
    expect(quotedSum([store('a', null, [{ ...q('Q-1', '1'), wider: true }])], 'EUR')).toBeNull();
  });
});

describe('devices as installed', () => {
  it('reads "model × count" pairs, with ×, x or *', () => {
    expect(parseDevices('G6-W×4, G6H x2,Model A*1')).toEqual([
      { model: 'G6-W', count: 4 },
      { model: 'G6H', count: 2 },
      { model: 'Model A', count: 1 },
    ]);
  });

  it('empty means "use the plan"; anything else is refused', () => {
    expect(parseDevices('  ')).toEqual([]);
    expect(parseDevices('G6-W')).toBeNull();
    expect(parseDevices('G6-W×two')).toBeNull();
  });
});
