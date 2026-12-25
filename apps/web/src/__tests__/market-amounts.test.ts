import { describe, expect, it } from 'vitest';
import { byMarket, stepsOf, totalsOf } from '../market-amounts.ts';

describe('amounts by market (E13, D-69)', () => {
  it('adds the stores of a market without losing a cent', () => {
    const row = { quoteEur: '10.10', poEur: '5.05', invoicedEur: '0.20', paidEur: '0.10' };
    expect(totalsOf([row, row, row])).toEqual({ quoted: 30.3, ordered: 15.15, invoiced: 0.6, paid: 0.3 });
  });

  const store = (quoteEur: string, poEur: string, invoicedEur: string, paidEur: string) => ({
    ...{ quoteEur, poEur, invoicedEur, paidEur },
  });

  it('counts every euro once, at the furthest step it has reached', () => {
    expect(stepsOf([store('100.00', '80.00', '50.00', '20.00')])).toEqual({
      ...{ paid: 20, invoiced: 30, ordered: 30, quoted: 20, total: 100 },
    });
  });

  it('the total is the sum of its parts when an order has no quotation (audit of 25 Dec)', () => {
    expect(stepsOf([store('0.00', '40.00', '0.00', '0.00')])).toMatchObject({ ordered: 40, total: 40 });
    expect(stepsOf([store('100.00', '0.00', '60.00', '60.00')])).toMatchObject({
      ...{ paid: 60, ordered: 0, quoted: 40, total: 100 },
    });
    // One store ordered without a quotation, another quoted without an order: neither hides the other.
    expect(stepsOf([store('0.00', '40.10', '0.00', '0.00'), store('30.20', '0.00', '0.00', '0.00')])).toEqual(
      { ...{ paid: 0, invoiced: 0, ordered: 40.1, quoted: 30.2, total: 70.3 } },
    );
  });

  it('keeps the stores of a country together', () => {
    const m = byMarket([{ countryCode: 'GR' }, { countryCode: 'PT' }, { countryCode: 'GR' }]);
    expect([...m].map(([c, r]) => [c, r.length])).toEqual([
      ['GR', 2],
      ['PT', 1],
    ]);
  });
});
