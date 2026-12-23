// I1 (D-58) — examples. Invented figures.
import { expect, it } from 'vitest';
import { dueOn, openBalance } from '../open-balance.ts';

const terms = { currency: 'EUR', limitCents: 100_000, paymentDays: 30 };
const invoice = (reference: string, cents: number, over: object = {}) => ({
  reference,
  cents,
  currency: 'EUR',
  invoiceDate: '2026-12-01',
  ...over,
});

it('is over the limit only above it', () => {
  const two = [invoice('A', 60_000), invoice('B', 40_000)];
  expect(openBalance(two, terms, '2026-12-22')).toMatchObject({ cents: 100_000, overLimit: false });
  const three = [...two, invoice('C', 1)];
  expect(openBalance(three, terms, '2026-12-22')).toMatchObject({ cents: 100_001, overLimit: true });
  expect(openBalance(three, { ...terms, limitCents: null }, '2026-12-22').overLimit).toBe(false);
});
it('names an invoice in another currency instead of converting it', () => {
  const list = [invoice('A', 10), invoice('G', 99, { currency: 'GBP' })];
  expect(openBalance(list, terms, '2026-12-22')).toMatchObject({ cents: 10, otherCurrency: ['G'] });
});
it('is overdue from the day after the agreed days', () => {
  expect(dueOn('2026-12-01', 30)).toBe('2026-12-31');
  expect(openBalance([invoice('A', 1)], terms, '2026-12-31').overdue).toEqual([]);
  expect(openBalance([invoice('A', 1)], terms, '2027-01-01').overdue).toEqual(['A']);
  expect(openBalance([invoice('A', 1)], { ...terms, paymentDays: null }, '2027-06-01').overdue).toEqual([]);
});
