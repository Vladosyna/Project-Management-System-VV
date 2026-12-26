import { expect, it } from 'vitest';
import type { WeeklyProject } from '../api.ts';
import { weekRows } from '../weekly-groups.ts';

const recordedOn = '2026-12-24';
const step = (name: string, doneOn: string, enteredLater = false, on = recordedOn) => ({
  ...{ step: name, doneOn, recordedOn: on, enteredLater },
});
const date = (from: string | null, to: string | null) => ({
  ...{ from, to, changedOn: recordedOn, enteredLater: false },
});
const store = (n: number, over: Partial<WeeklyProject>): WeeklyProject => ({
  ...{ siteId: `s${String(n)}`, projectId: `CLIENTA-ES-MAD-00${String(n)}`, name: `Store ${String(n)}` },
  ...{ steps: [], dates: [], ...over },
});

it('one row per kind of change, installations first, its stores by day', () => {
  const rows = weekRows([
    store(1, {
      steps: [step('card_complete', '2026-12-22', false, '2026-12-22'), step('installed', '2026-12-23')],
    }),
    store(2, {
      steps: [step('card_complete', '2026-12-21', false, '2026-12-22'), step('installed', '2026-12-22')],
    }),
    store(3, { steps: [step('card_complete', '2026-12-21')], dates: [date(null, '2027-01-12')] }),
  ]);
  expect(rows.map((r) => [r.what, r.stores.map((s) => s.siteId)])).toEqual([
    ['installed', ['s2', 's1']],
    ['date', ['s3']],
    ['card_complete', ['s2', 's3', 's1']],
  ]);
});

it('what was done before the week is not news: it is kept apart', () => {
  const projects = [store(1, { steps: [step('installed', '2026-12-02', true)] })];
  expect(weekRows(projects)).toEqual([]);
  expect(weekRows(projects, true).map((r) => [r.what, r.stores[0]?.on])).toEqual([
    ['installed', '2026-12-02'],
  ]);
});

it('a date moved twice is one move, and one moved back is none', () => {
  const twice = [date('2027-01-05', '2027-01-08'), date('2027-01-08', '2027-01-12')];
  expect(weekRows([store(1, { dates: twice })])[0]?.stores).toMatchObject([
    { from: '2027-01-05', on: '2027-01-12' },
  ]);
  const back = [date('2027-01-05', '2027-01-08'), date('2027-01-08', '2027-01-05')];
  expect(weekRows([store(1, { dates: back })])).toEqual([]);
});

it('the steps recorded together with the installation are not listed again', () => {
  const steps = ['card_complete', 'readiness_confirmed', 'go_no_go', 'installed'].map((n) =>
    step(n, '2026-12-23'),
  );
  expect(weekRows([store(1, { steps })]).map((r) => r.what)).toEqual(['installed']);
});
