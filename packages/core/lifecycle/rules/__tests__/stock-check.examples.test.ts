// R44 (D-59) — examples from design/stock-check-and-store-plan.md §4.3.
import { describe, expect, it } from 'vitest';
import { coveredAtStore, stockShortfalls, type StockNeed } from '../stock-check.ts';

const need = (over: Partial<StockNeed> = {}): StockNeed => ({
  siteId: 's1',
  date: '2026-12-18',
  workingDays: 5,
  reached: [],
  partnerId: 'p1',
  planned: new Map([['G6-W', 5]]),
  atStore: new Map(),
  ...over,
});
const stock = (n: number) => new Map([['p1:G6-W', n]]);

it('goods named only by model fill the codes of that model still open', () => {
  const planned = new Map([
    ['G6-W', 3],
    ['G6-B', 2],
    ['CBOX', 1],
  ]);
  const goods = [
    { name: 'G6', count: 3 },
    { name: 'g6-w', count: 1 },
  ];
  const covered = coveredAtStore(planned, goods, (code) => (code.startsWith('G6-') ? 'G6' : undefined));
  expect([...covered]).toEqual([
    ['G6-W', 3],
    ['G6-B', 1],
    ['CBOX', 0],
  ]);
});

describe('stockShortfalls (R44)', () => {
  it('enough in the store', () => {
    expect(stockShortfalls([need({ atStore: new Map([['G6-W', 5]]) })], new Map()).get('s1')).toEqual([]);
  });
  it('enough only with the installer’s stock', () => {
    const n = need({ atStore: new Map([['G6-W', 2]]) });
    expect(stockShortfalls([n], stock(3)).get('s1')).toEqual([]);
    expect(stockShortfalls([n], stock(1)).get('s1')).toEqual([{ itemCode: 'G6-W', short: 2 }]);
  });
  it('two stores of one installer: the earlier installation takes the stock first', () => {
    const later = need({ siteId: 'late', date: '2026-12-21', workingDays: 6 });
    const got = stockShortfalls([later, need()], stock(7));
    expect(got.get('s1')).toEqual([]);
    expect(got.get('late')).toEqual([{ itemCode: 'G6-W', short: 3 }]);
  });
  it('devices sent for several stores together serve the earlier installation first, only those stores (D-81)', () => {
    const later = need({ siteId: 'late', date: '2026-12-21', workingDays: 6 });
    const other = need({ siteId: 'other' });
    const shared = [{ siteIds: ['s1', 'late'], model: 'G6', count: 7 }];
    const got = stockShortfalls([later, need(), other], new Map(), shared, () => 'G6');
    expect(got.get('s1')).toEqual([]);
    expect(got.get('late')).toEqual([{ itemCode: 'G6-W', short: 3 }]);
    expect(got.get('other')).toEqual([{ itemCode: 'G6-W', short: 5 }]);
  });
  it('another installer’s stock does not count, nor any without an installer', () => {
    expect(stockShortfalls([need({ partnerId: 'p2' })], stock(9)).get('s1')).toHaveLength(1);
    expect(stockShortfalls([need({ partnerId: null })], stock(9)).get('s1')).toHaveLength(1);
  });
  it('10 working days before is checked, 11 is not; nor a store without a date or already installed', () => {
    expect(stockShortfalls([need({ workingDays: 10 })], new Map()).has('s1')).toBe(true);
    expect(stockShortfalls([need({ workingDays: 11 })], new Map()).has('s1')).toBe(false);
    expect(stockShortfalls([need({ date: null, workingDays: null })], new Map()).has('s1')).toBe(false);
    expect(stockShortfalls([need({ reached: ['installed'] })], new Map()).has('s1')).toBe(false);
  });
});
