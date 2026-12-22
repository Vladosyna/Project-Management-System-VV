// R14 / R46 (I3, D-58; SOP-DEL-01 §8 C2) — examples.
import { expect, it } from 'vitest';
import { poGap } from '../po-exception.ts';

const at = (over: object = {}) =>
  poGap({ installed: true, hasPo: false, exception: undefined, today: '2026-12-22', ...over });
const letter = (approved: boolean, poDue: string) => ({ exception: { approved, poDue } });

it('without a letter, or with one nobody approved, an installed store misses its PO (R14)', () => {
  expect(at()).toEqual({ r14: true, r46: false });
  expect(at(letter(false, '2027-01-15'))).toEqual({ r14: true, r46: false });
  expect(at({ installed: false })).toEqual({ r14: false, r46: false });
});
it('an approved letter holds through the due day; the day after it is R46, installed or not', () => {
  expect(at(letter(true, '2026-12-22'))).toEqual({ r14: false, r46: false });
  expect(at(letter(true, '2026-12-21'))).toEqual({ r14: false, r46: true });
  expect(at({ ...letter(true, '2026-12-21'), installed: false })).toEqual({ r14: false, r46: true });
});
it('the PO closes both', () => {
  expect(at({ ...letter(true, '2026-12-01'), hasPo: true })).toEqual({ r14: false, r46: false });
});
