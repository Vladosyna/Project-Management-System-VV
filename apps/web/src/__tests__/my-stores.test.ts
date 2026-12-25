// D-89: which stores are mine, as the main PM and as a PM beside.
import { expect, it } from 'vitest';
import { inMyStores, isMyStore } from '../my-stores.ts';

const main = { pmId: 'me', extraPmIds: ['other'] };
const beside = { pmId: 'other', extraPmIds: ['me'] };
const foreign = { pmId: 'other', extraPmIds: [] };
const which = (kind: string) =>
  [main, beside, foreign, undefined].map((s) => (inMyStores(s, kind, 'me') ? 1 : 0)).join('');

it('counts the stores where I am the main PM and where I was added', () => {
  expect([main, beside, foreign, { pmId: null }].map((s) => isMyStore(s, 'me'))).toEqual([
    true,
    true,
    false,
    false,
  ]);
});

it('shows one kind, both or everything', () => {
  expect({ all: which(''), mine: which('mine'), main: which('main'), beside: which('beside') }).toEqual({
    all: '1111',
    mine: '1100',
    main: '1000',
    beside: '0100',
  });
});

it("an engineer's stores are theirs too (D-98)", () => {
  const store = { pmId: 'other', extraPmIds: [], engineerId: 'me' };
  expect([isMyStore(store, 'me'), isMyStore(store, 'other'), isMyStore(store, 'third')]).toEqual([
    true,
    true,
    false,
  ]);
  expect(inMyStores(store, 'main', 'me')).toBe(false);
});
