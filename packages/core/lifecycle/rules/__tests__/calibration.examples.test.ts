// R3, R10, R11 (domain/rules.md) — examples.
import { expect, it } from 'vitest';
import { calibrationAlerts, type CalibrationInput } from '../calibration.ts';

const now = new Date('2027-02-10T10:00:00Z');
const on = (i: Partial<CalibrationInput>) => {
  const r = calibrationAlerts({
    now,
    installedOn: null,
    dpiaApproved: true,
    everDone: false,
    running: null,
    ...i,
  });
  return Object.entries(r).flatMap(([k, v]) => (v ? [k] : []));
};
const until = (iso: string) => ({ running: { accessUntil: new Date(iso) } });

it('R3: 7 days after the installation, not on day 6, never once calibrated or for an old store', () => {
  expect(on({ installedOn: '2027-02-03' })).toEqual(['r3']);
  expect(on({ installedOn: '2027-02-04' })).toEqual([]);
  expect(on({ installedOn: '2027-02-03', everDone: true })).toEqual([]);
  expect(on({ installedOn: '2026-12-31' })).toEqual([]);
});
it('R10: a calibration is running and the DPIA is not approved', () => {
  expect(on({ running: { accessUntil: null }, dpiaApproved: false })).toEqual(['r10']);
  expect(on({ dpiaApproved: false })).toEqual([]);
});
it('R11: less than 6 hours of access left, or none', () => {
  expect(on(until('2027-02-10T16:00:00Z'))).toEqual([]);
  expect(on(until('2027-02-10T15:59:00Z'))).toEqual(['r11']);
  expect(on(until('2027-02-10T09:00:00Z'))).toEqual(['r11']);
  expect(on({ running: { accessUntil: null } })).toEqual([]);
});
