// R17–R20 (domain/rules.md, case-rules.md): working time in Beijing for the teams, the store's country for the client.
import { describe, expect, it } from 'vitest';
import {
  etaMissing,
  etaPassed,
  notTriaged,
  replyOverdue,
  unsortedTooLong,
  updateOverdue,
  waitingForReply,
  workingHours,
} from '../case-alerts.ts';

const at = (s: string) => new Date(s);

describe('working hours of the team (09:00–18:00 Beijing, CN calendar)', () => {
  it.each([
    // Monday 7 Dec 2026, 09:00–13:00 Beijing.
    ['2026-12-07T01:00:00Z', '2026-12-07T05:00:00Z', 4],
    // Friday 17:00 to Monday 10:00: one hour each side of the weekend.
    ['2026-12-04T09:00:00Z', '2026-12-07T02:00:00Z', 2],
    // Sunday to Sunday evening.
    ['2026-12-06T01:00:00Z', '2026-12-06T10:00:00Z', 0],
  ])('%s → %s = %d', (from, to, hours) => {
    expect(workingHours(at(from), at(to))).toBe(hours);
  });
});

describe('case alerts', () => {
  it('R17: a new P0 case after 4 working hours, others after 1 working day', () => {
    const c = { status: 'new', createdAt: at('2026-12-07T01:00:00Z') };
    expect(notTriaged({ ...c, priority: 'P0' }, at('2026-12-07T05:00:00Z'))).toBe(false);
    expect(notTriaged({ ...c, priority: 'P0' }, at('2026-12-07T05:30:00Z'))).toBe(true);
    expect(notTriaged({ ...c, priority: 'P1' }, at('2026-12-07T10:00:00Z'))).toBe(false);
    expect(notTriaged({ ...c, priority: 'P1' }, at('2026-12-08T02:00:00Z'))).toBe(true);
    expect(notTriaged({ ...c, status: 'triaged', priority: 'P0' }, at('2026-12-09T02:00:00Z'))).toBe(false);
  });

  it('R18: no ETA after 2 working days; nobody has taken it → not yet', () => {
    const since = at('2026-12-03T02:00:00Z'); // Thursday → due Monday 7 Dec
    expect(etaMissing({ eta: null, since }, at('2026-12-07T09:00:00Z'))).toBe(false);
    expect(etaMissing({ eta: null, since }, at('2026-12-08T02:00:00Z'))).toBe(true);
    expect(etaMissing({ eta: '2026-12-20', since }, at('2026-12-08T02:00:00Z'))).toBe(false);
    expect(etaMissing({ eta: null, since: null }, at('2026-12-08T02:00:00Z'))).toBe(false);
  });

  it('R19: the day after the ETA, in Beijing', () => {
    expect(etaPassed('2026-12-07', at('2026-12-07T15:59:00Z'))).toBe(false);
    expect(etaPassed('2026-12-07', at('2026-12-07T16:01:00Z'))).toBe(true);
    expect(etaPassed(null, at('2026-12-07T16:01:00Z'))).toBe(false);
  });

  it('R20: P0 daily, P1 twice a week, P2 weekly; only while visible and unresolved', () => {
    const c = { status: 'in_progress', visibility: 'client' };
    const last = at('2026-11-30T10:00:00Z'); // Monday
    const late = (priority: 'P0' | 'P1' | 'P2', now: string, more = {}) =>
      updateOverdue({ ...c, ...more, priority }, last, at(now), 'GB');
    expect(late('P0', '2026-12-01T10:00:00Z')).toBe(false);
    expect(late('P0', '2026-12-02T10:00:00Z')).toBe(true);
    expect(late('P1', '2026-12-03T10:00:00Z')).toBe(false);
    expect(late('P1', '2026-12-04T10:00:00Z')).toBe(true);
    expect(late('P2', '2026-12-07T10:00:00Z')).toBe(false);
    expect(late('P2', '2026-12-08T10:00:00Z')).toBe(true);
    expect(late('P0', '2026-12-08T10:00:00Z', { visibility: 'internal' })).toBe(false);
    expect(late('P0', '2026-12-08T10:00:00Z', { status: 'resolved' })).toBe(false);
  });

  it('R30: the first letter after our last one, per thread; late after 2 working days', () => {
    const m = (id: string, threadId: string, direction: 'in' | 'out', day: string) => ({
      ...{ id, threadId, direction },
      sentAt: at(`2026-12-${day}T10:00:00Z`),
    });
    const letters = [
      m('d', 'x', 'in', '04'),
      m('a', 'x', 'in', '01'),
      m('b', 'x', 'out', '02'),
      m('c', 'x', 'in', '03'),
      m('e', 'y', 'in', '01'),
      m('f', 'y', 'out', '02'),
    ];
    expect(waitingForReply(letters).map((l) => l.id)).toEqual(['c']);
    // Thursday → Monday is the second working day, Tuesday the third.
    expect(replyOverdue(at('2026-12-03T10:00:00Z'), at('2026-12-07T10:00:00Z'), 'GB')).toBe(false);
    expect(replyOverdue(at('2026-12-03T10:00:00Z'), at('2026-12-08T10:00:00Z'), 'GB')).toBe(true);
  });

  it('R23: a letter not sorted by the end of the next working day in China', () => {
    const friday = at('2026-12-04T02:00:00Z');
    expect(unsortedTooLong(friday, at('2026-12-07T09:00:00Z'))).toBe(false);
    expect(unsortedTooLong(friday, at('2026-12-08T01:00:00Z'))).toBe(true);
  });
});
