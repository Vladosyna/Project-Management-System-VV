import { describe, expect, it } from 'vitest';
import { byMarket, stepsOf, totalsOf } from '../market-amounts.ts';

describe('amounts by market (E13, D-69)', () => {
  it('adds the stores of a market without losing a cent', () => {
    const row = { quoteEur: '10.10', poEur: '5.05', invoicedEur: '0.20', paidEur: '0.10' };
    expect(totalsOf([row, row, row])).toEqual({ quoted: 30.3, ordered: 15.15, invoiced: 0.6, paid: 0.3 });
  });

  it('counts every euro once, at the furthest step it has reached', () => {
    expect(stepsOf({ quoted: 100, ordered: 80, invoiced: 50, paid: 20 })).toEqual({
      paid: 20,
      invoiced: 30,
      ordered: 30,
      quoted: 20,
    });
  });

  it('never goes below zero when an order is above the quotation or was not recorded', () => {
    expect(stepsOf({ quoted: 10, ordered: 40, invoiced: 0, paid: 0 })).toMatchObject({
      ordered: 40,
      quoted: 0,
    });
    expect(stepsOf({ quoted: 100, ordered: 0, invoiced: 60, paid: 60 })).toEqual({
      paid: 60,
      invoiced: 0,
      ordered: 0,
      quoted: 40,
    });
  });

  it('keeps the stores of a country together', () => {
    const m = byMarket([{ countryCode: 'GR' }, { countryCode: 'PT' }, { countryCode: 'GR' }]);
    expect([...m].map(([c, r]) => [c, r.length])).toEqual([
      ['GR', 2],
      ['PT', 1],
    ]);
  });
});
