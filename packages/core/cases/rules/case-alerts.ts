// R17–R20 and R30 (case-alerts.config.ts). Pure functions; the query feeds them.
import {
  addDays,
  addWorkingDays,
  type CalendarId,
  isWorkingDay,
  localDateIn,
  workingDaysBetween,
} from '../../calendar/index.ts';
import {
  clientUpdateRule,
  etaRule,
  inboxRule,
  replyRule,
  teamClock,
  triageRule,
} from './case-alerts.config.ts';

type Priority = 'P0' | 'P1' | 'P2';

/** Hour of the day (0–24) of an instant in the team's time zone. */
const hourOf = (at: Date) => {
  const [h = '0', m = '0'] = new Intl.DateTimeFormat('en-GB', {
    timeZone: teamClock.timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .format(at)
    .split(':');
  return Number(h) + Number(m) / 60;
};

/** Working hours of the team between two instants; stops counting once `enough` is passed. */
export function workingHours(from: Date, to: Date, enough = Infinity): number {
  if (to <= from) return 0;
  const [first, last] = [localDateIn(from, teamClock.timeZone), localDateIn(to, teamClock.timeZone)];
  const clamp = (h: number) => Math.min(Math.max(h, teamClock.from), teamClock.to);
  let sum = 0;
  for (let day = first; day <= last && sum <= enough; day = addDays(day, 1)) {
    if (!isWorkingDay(day, teamClock.calendar)) continue;
    const start = day === first ? clamp(hourOf(from)) : teamClock.from;
    const end = day === last ? clamp(hourOf(to)) : teamClock.to;
    sum += Math.max(0, end - start);
  }
  return sum;
}

/** R17: a new case not triaged in time. */
export const notTriaged = (c: { status: string; priority: Priority; createdAt: Date }, now: Date) => {
  const limit = triageRule.hours[c.priority];
  return c.status === 'new' && workingHours(c.createdAt, now, limit) > limit;
};

/** R18: no ETA 2 working days after acceptance or assignment. */
export const etaMissing = (w: { eta: string | null; since: Date | null }, now: Date) =>
  w.eta === null &&
  w.since !== null &&
  localDateIn(now, teamClock.timeZone) >
    addWorkingDays(localDateIn(w.since, teamClock.timeZone), etaRule.daysToSet, teamClock.calendar);

/** R19: the ETA has passed. How many ETAs the item had by then is its slip count. */
export const etaPassed = (eta: string | null, now: Date) =>
  eta !== null && localDateIn(now, teamClock.timeZone) > eta;

/** R20: the client of a visible, unresolved case has had no update for longer than its rhythm. */
export const updateOverdue = (
  c: { status: string; visibility: string; priority: Priority },
  lastUpdate: Date,
  now: Date,
  calendar: CalendarId,
) =>
  c.visibility === 'client' &&
  c.status !== 'resolved' &&
  c.status !== 'closed' &&
  workingDaysBetween(localDateIn(lastUpdate, 'UTC'), localDateIn(now, 'UTC'), calendar) >
    clientUpdateRule.everyDays[c.priority];

export interface LetterMark {
  readonly id: string;
  readonly threadId: string;
  readonly direction: 'in' | 'out';
  readonly sentAt: Date;
}
/** R30: in each mail thread the first letter of the client that came after our last one. One reply answers all before it. */
export function waitingForReply(letters: readonly LetterMark[]): LetterMark[] {
  const waiting = new Map<string, LetterMark>();
  for (const m of [...letters].sort((a, b) => a.sentAt.getTime() - b.sentAt.getTime())) {
    if (m.direction === 'out') waiting.delete(m.threadId);
    else if (!waiting.has(m.threadId)) waiting.set(m.threadId, m);
  }
  return [...waiting.values()];
}
export const replyOverdue = (sentAt: Date, now: Date, calendar: CalendarId) =>
  workingDaysBetween(localDateIn(sentAt, 'UTC'), localDateIn(now, 'UTC'), calendar) > replyRule.days;
/** R23: a letter nobody has put into a case, or taken off the list, for over a working day. */
export const unsortedTooLong = (receivedAt: Date, now: Date) =>
  workingDaysBetween(
    localDateIn(receivedAt, teamClock.timeZone),
    localDateIn(now, teamClock.timeZone),
    teamClock.calendar,
  ) > inboxRule.days;
