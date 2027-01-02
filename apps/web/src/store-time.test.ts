import { expect, it } from 'vitest';
import { storeClock, storeMoment } from './store-time.ts';

it('a time of the sheet is the clock of the store, in winter and in summer, and reads back the same', () => {
  expect(storeMoment('2026-12-19', '17:30', 'ES')).toBe('2026-12-19T16:30:00.000Z');
  expect(storeMoment('2026-07-19', '17:30', 'ES')).toBe('2026-07-19T15:30:00.000Z');
  expect(storeMoment('2026-10-25', '12:00', 'LT')).toBe('2026-10-25T10:00:00.000Z');
  expect(storeClock('2026-12-19T16:30:00.000Z', 'ES')).toEqual({ day: '2026-12-19', time: '17:30' });
  expect(storeMoment('2026-12-19', '17:30', 'XX')).toBe('2026-12-19T17:30:00.000Z');
});
it('a day or an hour that does not exist is refused', () => {
  expect(storeMoment('2026-02-30', '10:00', 'ES')).toBeUndefined();
  expect(storeMoment('2026-03-29', '02:30', 'ES')).toBeUndefined();
});
