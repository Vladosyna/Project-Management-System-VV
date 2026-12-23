// D-31, I9 (D-58) — examples.
import { expect, it } from 'vitest';
import { ANY_FIRMWARE, concerns } from '../known-issue.ts';

const device = { model: 'G6E', firmware: '2.1', sn: 'AB12-0007' };

it('matches one firmware of one model, exactly', () => {
  expect(concerns({ model: 'g6e', firmware: '2.1', snPrefix: null }, device)).toBe(true);
  expect(concerns({ model: 'G6E', firmware: '2.10', snPrefix: null }, device)).toBe(false);
  expect(concerns({ model: 'G6', firmware: '2.1', snPrefix: null }, device)).toBe(false);
});
it('matches a batch by the start of the SN, whatever the firmware', () => {
  const batch = { model: 'G6E', firmware: ANY_FIRMWARE, snPrefix: 'ab12' };
  expect(concerns(batch, device)).toBe(true);
  expect(concerns(batch, { ...device, firmware: null })).toBe(true);
  expect(concerns(batch, { ...device, sn: 'XAB12-1' })).toBe(false);
  expect(concerns({ ...batch, firmware: '3.0' }, device)).toBe(false);
});
