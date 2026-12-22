import { expect, it } from 'vitest';
import type { CaseRow, OpenAction, ProgrammeTrackerRow } from '../api.ts';
import { workList } from '../work-list.ts';

const action = (id: string, due: string, overdue = false, kind = 'manual') =>
  ({ id, projectId: null, title: id, due, overdue, source: { kind, ref: null } }) as unknown as OpenAction;
const kase = (id: string, priority: string) =>
  ({ id, number: id, priority, title: 't', committedClientDate: null }) as unknown as CaseRow;

it('puts late work, stores at risk and urgent cases first, then this week, then the rest', () => {
  const store = { siteId: 's', projectId: 'P', name: 'Site', plannedInstallationDate: '2026-12-24' };
  const list = workList('2026-12-22', {
    actions: [
      action('far', '2027-02-01'),
      action('week', '2026-12-29'),
      action('late', '2026-12-10', true),
      action('later-late', '2026-12-20', true, 'alert'),
    ],
    atRisk: [store as unknown as ProgrammeTrackerRow],
    cases: [kase('CS-1', 'P1'), kase('CS-2', 'P3')],
  });
  expect(list.map((i) => `${i.group}:${i.key}`)).toEqual([
    'now:a-late',
    'now:a-later-late',
    'now:s-s',
    'now:c-CS-1',
    'week:a-week',
    'later:a-far',
    'later:c-CS-2',
  ]);
  expect(list[1]?.kind).toBe('alert');
});
