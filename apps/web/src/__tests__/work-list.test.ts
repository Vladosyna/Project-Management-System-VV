import { expect, it } from 'vitest';
import type { CaseRow, OpenAction, ProgrammeTrackerRow } from '../api.ts';
import { oneLineEach, waitingOnOthers, workList } from '../work-list.ts';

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

it('a case shows its internal ETA; a late one and a store whose date is gone are late work', () => {
  const store = (id: string, date: string) =>
    ({ siteId: id, projectId: id, name: id, plannedInstallationDate: date }) as ProgrammeTrackerRow;
  const list = workList('2026-12-23', {
    actions: [],
    atRisk: [store('gone', '2026-12-20'), store('soon', '2026-12-24')],
    cases: [{ ...kase('CS-1', 'P3'), eta: '2026-12-21', committedClientDate: '2027-01-10' }],
  });
  expect(list.map((i) => [i.id, i.group, i.date, i.overdue])).toEqual([
    ['gone', 'now', '2026-12-20', true],
    ['CS-1', 'now', '2026-12-21', true],
    ['soon', 'now', '2026-12-24', false],
  ]);
});

it('a case due within the week stands with the work of the week, by its date', () => {
  const list = workList('2026-12-26', {
    actions: [action('later-in-week', '2026-12-30')],
    atRisk: [],
    cases: [
      { ...kase('CS-1', 'P2'), eta: '2026-12-26' },
      { ...kase('CS-2', 'P2'), eta: '2027-01-20' },
    ],
  });
  expect(list.map((i) => `${i.group}:${i.id}`)).toEqual(['week:CS-1', 'week:later-in-week', 'later:CS-2']);
});

it('sums up who outside OCS owes us an answer, the oldest first', () => {
  const by = (name: string, due: string) => ({ ...action(due, due), owner: { name } }) as OpenAction;
  const ours = { ...action('x', '2026-01-01'), owner: { userId: 'u', name: 'Person 01' } } as OpenAction;
  expect(
    waitingOnOthers([
      by('Market', '2026-12-20'),
      by('Market', '2026-12-10'),
      by('Partner A', '2026-12-01'),
      ours,
    ]),
  ).toEqual([
    { name: 'Partner A', count: 1, oldest: '2026-12-01' },
    { name: 'Market', count: 2, oldest: '2026-12-10' },
  ]);
});

it('the same alert of one owner in three stores or more is one line; other owners and rules stay apart', () => {
  const alert = (id: string, rule: string, owner = 'pm-1') => ({
    ...action(id, `2026-12-${id}`, false, 'alert'),
    projectId: `P-${id}`,
    owner: { userId: owner, name: owner },
    source: { kind: 'alert', ref: `${rule}:${id}` },
  });
  const list = workList('2026-12-22', {
    actions: [
      ...[alert('24', 'R50'), alert('23', 'R50'), alert('26', 'R50'), alert('25', 'R14')],
      ...[alert('27', 'R50', 'pm-2'), alert('28', 'R50', 'pm-2')],
      // Every R44 has its own facts: never one line.
      ...[alert('29', 'R44'), alert('30', 'R44'), alert('31', 'R44')],
    ],
    atRisk: [],
    cases: [],
  });
  const lines = oneLineEach(list);
  expect(lines.map((x) => x.key)).toEqual(['g-a-23', 'a-25', 'a-27', 'a-28', 'a-29', 'a-30', 'a-31']);
  expect(lines[0]?.same?.map((x) => x.projectId)).toEqual(['P-23', 'P-24', 'P-26']);
});
