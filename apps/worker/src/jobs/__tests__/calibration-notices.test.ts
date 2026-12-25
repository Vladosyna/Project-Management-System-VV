// R51 and R52 (D-98): who hears about a calibration, and when it is over.
import { expect, it } from 'vitest';
import { calibrationNotices, type CalibrationRow } from '../calibration-notices.ts';

const row: CalibrationRow = { id: 'c1', part: null, accessFrom: null, accessUntil: null, state: 'requested' };
const hours = { accessFrom: '2027-02-10T08:00:00.000Z', accessUntil: '2027-02-12T08:00:00.000Z' };
const on = (more: Partial<CalibrationRow>, engineerId: string | null = 'e1', directors = ['d1']) =>
  calibrationNotices(
    [{ siteId: 's1', projectId: 'CLIENTA-ES-MAD-001', engineerId, calibrations: [{ ...row, ...more }] }],
    directors,
  );
const refs = (r: ReturnType<typeof on>) => r.raise.map((n) => `${n.ref} ${n.ownerId ?? 'PM'} ${n.level}`);

it('R51: every director is asked to get the approval; the engineer hears nothing yet', () => {
  expect(refs(on({}, 'e1', ['d1', 'd2']))).toEqual(['R51:c1:ask:d1 d1 P1', 'R51:c1:ask:d2 d2 P1']);
  expect(on({}).over).toEqual(['R51:c1:again:d1', 'R51:c1:seen:d1', 'R52:c1:pm', 'R52:c1:e1']);
});
it('R52: with the hours recorded the engineer is told, the directors no longer', () => {
  const r = on({ state: 'access_planned', ...hours });
  expect(refs(r)).toEqual(['R52:c1:e1 e1 P1']);
  expect(r.raise[0]?.title).toBe(
    'CLIENTA-ES-MAD-001: calibrate it, access from 2027-02-10 08:00 UTC to 2027-02-12 08:00 UTC (R52)',
  );
  expect(r.over).toContain('R51:c1:ask:d1');
  expect(refs(on({ state: 'access_ended', ...hours }))).toEqual(['R51:c1:again:d1 d1 P1']);
});
it('no approval needed: the directors see it, the engineer may start, also with one part of a large site', () => {
  const r = on({ state: 'ready', part: 'Shop 01' });
  expect(refs(r)).toEqual(['R51:c1:seen:d1 d1 P2', 'R52:c1:e1 e1 P1']);
  expect(r.raise[1]?.title).toContain('CLIENTA-ES-MAD-001, Shop 01: can be calibrated now');
});
it('no engineer: the PM is told to have one named', () => {
  const r = on({ state: 'ready' }, null);
  expect(refs(r)).toEqual(['R51:c1:seen:d1 d1 P2', 'R52:c1:pm PM P1']);
  expect(r.raise[1]?.title).toContain('no engineer yet');
});
it('without a DPIA, done or withdrawn: nothing, and what was raised is over', () => {
  expect(on({ state: 'waiting_dpia' }).raise).toEqual([]);
  expect(on({ state: null })).toEqual({
    raise: [],
    over: ['R51:c1:ask:d1', 'R51:c1:again:d1', 'R51:c1:seen:d1', 'R52:c1:pm', 'R52:c1:e1'],
  });
});
