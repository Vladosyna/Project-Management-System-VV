import { expect, it } from 'vitest';
import type { CalibrationQueueRow } from '../api.ts';
import { canRecord, hoursLeft, recordCalibration, stateOfRank, stateRank } from '../calibration-view.ts';

const row = (state: CalibrationQueueRow['state'], requestedOn: string | null = '2026-12-24') =>
  ({
    state,
    requestedOn,
    partsDone: 0,
    partsUnderWay: [],
  }) as Partial<CalibrationQueueRow> as CalibrationQueueRow;

it('offers each step only where it can be recorded', () => {
  const steps = (r: CalibrationQueueRow) =>
    (['request', 'access', 'complete'] as const).filter((s) => canRecord(r, s));
  expect(steps(row('to_request', null))).toEqual(['request']);
  expect(steps(row('waiting_dpia', null))).toEqual(['request']);
  expect(steps(row('waiting_dpia'))).toEqual([]);
  expect(steps(row('requested'))).toEqual(['access']);
  expect(steps(row('access_planned'))).toEqual(['access']); // not calibrated before the access opens
  expect(steps(row('access_open'))).toEqual(['access', 'complete']);
  expect(steps(row('ready', null))).toEqual(['request', 'complete']); // nobody has to be asked (D-98)
  expect(steps({ ...row('ready', null), partsDone: 1 })).toEqual([]);
  expect(steps(row('access_ended'))).toEqual(['access', 'complete']);
});

it('puts what can be calibrated now first, and never shows more hours than are left', () => {
  expect(stateOfRank('0')).toBe('ready');
  expect(stateRank('access_planned')).toBe('2');
  expect(hoursLeft('2026-12-27T10:00:00Z', new Date('2026-12-25T10:30:00Z'))).toBe(47);
  expect(hoursLeft('2026-12-25T10:00:00Z', new Date('2026-12-25T10:30:00Z'))).toBe(0);
});

it('one refused store stops nobody else', async () => {
  const stores = ['1', '2'].map((n) => ({ siteId: n, projectId: `CLIENTA-ES-MAD-00${n}` }));
  const write = (id: string) => Promise.resolve(id === '1' ? ('invalid' as const) : ('ok' as const));
  const result = await recordCalibration(stores, 'request', {}, write);
  expect(result).toEqual({ done: 1, refused: ['CLIENTA-ES-MAD-001'] });
});
