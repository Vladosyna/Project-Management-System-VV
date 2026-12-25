// Visual audit of 25 Dec, step 3: what is left at a store after its installation.
import { expect, it } from 'vitest';
import { afterInstallation } from './after-installation.ts';
import type { CommercialRecord, SiteCalibration, SiteLifecycle } from './api.ts';

const life = (...steps: string[]) =>
  ({
    steps: steps.map((step) => ({ step, doneOn: '2026-12-03', evidence: 'Photos' })),
  }) as unknown as SiteLifecycle;
const calibration = (patch: Partial<SiteCalibration> = {}): SiteCalibration => ({
  dpiaApproved: true,
  approvalNeeded: false,
  byParts: false,
  partsUnderWay: [],
  running: null,
  done: [],
  ...patch,
});
const invoice = (reference: string, status: string, recordDate: string, confirmed = true) =>
  ({ kind: 'client_invoice', reference, status, recordDate, confirmed }) as CommercialRecord;
const row = (doneOn: string, moreToCome = false) =>
  ({ doneOn, moreToCome }) as unknown as SiteCalibration['done'][number];
const states = (rows: ReturnType<typeof afterInstallation>) => rows.map((r) => `${r.key} ${r.state}`);

it('the calibration is next, and an invoice may already be out', () => {
  const rows = afterInstallation(life('installed'), calibration(), [
    invoice('INV-1', 'issued', '2026-12-17'),
    invoice('INV-2', 'issued', '2026-12-18', false),
  ]);
  expect(states(rows)).toEqual([
    'installed done',
    'calibrated now',
    'accepted later',
    'invoiced done',
    'paid later',
  ]);
  expect(rows[3]).toMatchObject({ doneOn: '2026-12-17', note: 'INV-1' });
});

it('without a DPIA the calibration waits (D-34 C2), so the acceptance is the one to work on', () => {
  const rows = afterInstallation(life('installed'), calibration({ dpiaApproved: false }), []);
  expect(states(rows).slice(0, 3)).toEqual(['installed done', 'calibrated later', 'accepted now']);
  expect(rows[1]?.waits).toBe('dpia');
});

it('a store is calibrated only when no part of it still has to follow', () => {
  const done = (c: SiteCalibration) => afterInstallation(life('installed'), c, undefined)[1]?.doneOn;
  expect(done(calibration({ done: [row('2026-12-10'), row('2026-12-08')] }))).toBe('2026-12-10');
  expect(done(calibration({ done: [row('2026-12-10', true)] }))).toBeNull();
  expect(done(calibration({ done: [row('2026-12-10')], running: row('2026-12-12') }))).toBeNull();
});

it('is paid when every invoice is; what the role may not see is left out', () => {
  const paid = (...r: CommercialRecord[]) =>
    afterInstallation(life('installed', 'accepted'), calibration(), r).at(-1)?.doneOn;
  expect(paid(invoice('INV-1', 'issued', '2026-12-17'), invoice('INV-1', 'paid', '2026-12-20'))).toBe(
    '2026-12-20',
  );
  expect(paid(invoice('INV-1', 'paid', '2026-12-20'), invoice('INV-2', 'issued', '2026-12-17'))).toBeNull();
  expect(states(afterInstallation(life('installed', 'accepted'), undefined, undefined))).toEqual([
    'installed done',
    'accepted done',
  ]);
});
