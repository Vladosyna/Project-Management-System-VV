// R45 (I6, D-58) — examples.
import { expect, it } from 'vitest';
import { accessState } from '../access-expiry.ts';

const at = (over: Partial<Parameters<typeof accessState>[0]>) =>
  accessState({ expiresOn: null, revokedOn: null, holderLeft: false, today: '2026-12-22', ...over });

it('expires in 7 days: expiring; in 8: held; on the day: expiring; the day after: expired', () => {
  expect(at({ expiresOn: '2026-12-29' })).toBe('expiring');
  expect(at({ expiresOn: '2026-12-30' })).toBe('held');
  expect(at({ expiresOn: '2026-12-22' })).toBe('expiring');
  expect(at({ expiresOn: '2026-12-21' })).toBe('expired');
});
it('no end date: held; the holder left: give it back; given back: nothing more to do', () => {
  expect(at({})).toBe('held');
  expect(at({ holderLeft: true })).toBe('holder_left');
  expect(at({ holderLeft: true, revokedOn: '2026-12-20' })).toBe('revoked');
});
