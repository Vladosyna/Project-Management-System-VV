import { expect, it } from 'vitest';
import { partnersForMarket } from '../partners-for-market.ts';

const partners = [
  { id: 'a', name: 'Partner A', countryCode: 'IE' },
  { id: 'b', name: 'Partner B', countryCode: 'EE' },
];

it('offers every installer: those of the market first, the others with their country', () => {
  expect(partnersForMarket(partners, 'EE', 'en')).toEqual([
    { id: 'b', label: 'Partner B' },
    { id: 'a', label: 'Partner A · Ireland' },
  ]);
});

it('a market without an installer of its own still has a choice', () => {
  expect(partnersForMarket(partners, 'LT', 'en')).toHaveLength(2);
});
