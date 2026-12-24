import { expect, it } from 'vitest';
import { poLessInstaller } from '../po-less-installer.ts';

const cost = (siteId: string, quotedEur: string | null, invoicedEur: string | null = null) => ({
  ...{ siteId, quotedEur, invoicedEur },
});
const po = (siteId: string, poEur: string, more = {}) => ({
  ...{ siteId, poEur, poCount: 1, noFacts: false },
  ...more,
});

it('takes the invoice before the quote; a store with one side missing is not in the total', () => {
  const { stores, total } = poLessInstaller(
    [
      cost('a', '100.10', '120.30'),
      cost('b', '80.00'),
      cost('c', '50.00'),
      cost('d', null),
      cost('e', '10.00'),
    ],
    [
      po('a', '200.00'),
      po('b', '70.00'),
      po('c', '0.00', { poCount: 0 }),
      po('d', '90.00'),
      po('e', '5.00', { noFacts: true }),
    ],
  );
  expect([...stores.values()]).toEqual([
    { po: '200.00', left: '79.70' },
    { po: '70.00', left: '-10.00' },
    { po: null, left: null },
    { po: '90.00', left: null },
    { po: null, left: null },
  ]);
  expect(total).toEqual({ stores: 2, po: '270.00', installer: '200.30', left: '69.70' });
});
