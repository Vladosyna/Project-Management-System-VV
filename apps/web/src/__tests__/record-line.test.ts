// Audit of 25 Dec: nobody confirms an amount unseen, and an invoice above the client's order says so before the click.
import { describe, expect, it } from 'vitest';
import type { CommercialPortfolioRow, Confirmation } from '../api.ts';
import { amountMissing, kindKey, poCheck, sourceKind, sumEur } from '../record-line.ts';

const record = (what: string, eur: string | null, more: object = {}): Confirmation => ({
  ...{ kind: 'commercial', id: what, clientId: 'c1', siteId: 's1', label: what },
  details: {
    ...{ what, status: null, reference: 'R-1', on: null, who: null, countryCode: null, siteIds: ['s1'] },
    money: eur === null ? null : { amount: eur, currency: 'EUR', eur },
    ...more,
  },
});
const store = (siteId: string, poEur: string, invoicedEur: string, poCount = 1) =>
  ({ siteId, poEur, invoicedEur, poCount, noFacts: false }) as CommercialPortfolioRow;

describe('a record to confirm', () => {
  it('has its kind in words, and says when its amount is missing', () => {
    expect(kindKey(record('client_invoice', '10.00'))).toBe('commercial.kind.client_invoice');
    expect(kindKey({ ...record('quote', '10.00'), kind: 'installerQuote' })).toBe(
      'proposals.kind.installerQuote',
    );
    const missing = (r: Confirmation) => r.details !== undefined && amountMissing(r.details);
    expect(missing(record('client_po', null))).toBe(true);
    expect(missing(record('client_po', '10.00'))).toBe(false);
    expect(missing(record('dpia', null))).toBe(false);
  });

  it('adds up without rounding errors and leaves out what has no amount', () => {
    expect(sumEur([record('client_po', '0.10'), record('client_po', '0.20'), record('dpia', null)])).toBe(
      0.3,
    );
    expect(sumEur([record('dpia', null)])).toBeNull();
  });

  it('compares a client invoice with the orders of its stores and what was invoiced before', () => {
    const invoice = record('client_invoice', '60.00');
    expect(poCheck(invoice, [store('s1', '100.00', '0.00')])).toEqual({ state: 'ok', ordered: 100, over: 0 });
    expect(poCheck(invoice, [store('s1', '100.00', '50.00')])).toEqual({
      ...{ state: 'over', ordered: 100, over: 10 },
    });
    expect(poCheck(invoice, [store('s1', '0.00', '0.00', 0)])).toEqual({ state: 'none' });
    const both = record('client_invoice', '60.00', { siteIds: ['s1', 's2'] });
    expect(poCheck(both, [store('s1', '30.00', '0.00'), store('s2', '30.00', '0.00')])?.state).toBe('ok');
    // A store the person may not see: nothing is said rather than something wrong.
    expect(poCheck(both, [store('s1', '30.00', '0.00')])).toBeNull();
    expect(
      poCheck(record('client_invoice', '60.00', { status: 'paid' }), [store('s1', '1.00', '0.00')]),
    ).toBeNull();
    expect(poCheck(record('client_po', '60.00'), [store('s1', '1.00', '0.00')])).toBeNull();
  });

  it('shows where it came from: a letter, a file or a person', () => {
    expect(['<a1@example.com>', 'Message 0041', 'list.xlsx, row 2', 'phone call'].map(sourceKind)).toEqual([
      ...['mail', 'mail', 'file', 'person'],
    ]);
  });
});
