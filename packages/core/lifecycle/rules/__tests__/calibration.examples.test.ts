// R3, R10, R11 (domain/rules.md) — examples.
import { expect, it } from 'vitest';
import {
  calibrationAlerts,
  calibrationState,
  installedDay,
  isCalibrated,
  needsApproval,
  type CalibrationInput,
} from '../calibration.ts';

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
  expect(on({ installedOn: '2027-02-04', dpiaApproved: false })).toEqual([]);
  expect(on({ installedOn: '2027-02-03', everDone: true })).toEqual([]);
  expect(on({ installedOn: '2026-12-31', dpiaApproved: false })).toEqual([]);
});
it('R50: installed with an approved DPIA, whenever that was, until calibrated or until R3 takes over', () => {
  expect(on({ installedOn: '2026-12-15' })).toEqual(['r50']);
  expect(on({ installedOn: '2027-02-10' })).toEqual(['r50']);
  expect(on({ installedOn: '2026-12-15', everDone: true })).toEqual([]);
  expect(on({})).toEqual([]);
});
it('what a store waits for, and since when it stands installed', () => {
  const state = (dpiaApproved: boolean, accessUntil?: string | null, accessFrom = now) =>
    calibrationState({
      now,
      dpiaApproved,
      approval: true,
      running:
        accessUntil === undefined
          ? null
          : { accessFrom, accessUntil: accessUntil ? new Date(accessUntil) : null },
    });
  expect(state(false, null)).toBe('waiting_dpia');
  expect(state(true)).toBe('to_request');
  expect(state(true, null)).toBe('requested');
  expect(state(true, '2027-02-11T10:00:00Z')).toBe('access_open');
  expect(state(true, '2027-02-10T09:00:00Z')).toBe('access_ended');
  expect(state(true, '2027-02-13T10:00:00Z', new Date('2027-02-11T10:00:00Z'))).toBe('access_planned');
  expect(installedDay([{ step: 'accepted', doneOn: '2027-02-05' }])).toBe('2027-02-05');
  expect(installedDay([{ step: 'readiness_confirmed', doneOn: '2027-02-05' }])).toBeNull();
});
it('D-98: only a client that approves is waited for, and never for a large site', () => {
  const of = (clientApproves: boolean, standard: 'L' | 'S') => needsApproval({ clientApproves, standard });
  expect([of(true, 'S'), of(true, 'L'), of(false, 'S')]).toEqual([true, false, false]);
  const state = (accessFrom: Date | null, dpiaApproved = true) =>
    calibrationState({
      now,
      dpiaApproved,
      approval: false,
      running: { accessFrom, accessUntil: accessFrom },
    });
  expect([state(null), state(null, false)]).toEqual(['ready', 'waiting_dpia']);
  expect(state(new Date('2027-02-11T10:00:00Z'))).toBe('access_planned'); // hours on record count for everybody
  expect(isCalibrated([])).toBe(false);
  expect(isCalibrated([{ moreToCome: true }])).toBe(false);
  expect(isCalibrated([{ moreToCome: true }, { moreToCome: false }])).toBe(true);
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
