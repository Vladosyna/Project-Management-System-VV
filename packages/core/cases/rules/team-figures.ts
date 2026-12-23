// domain/case-rules.md "Metrics": the figures of one week, per team and for the cases. Counts and medians only, no person
// is named. Days are working days of the teams (case-alerts.config.ts); a week is Monday to Sunday there.
import { localDateIn, workingDaysBetween } from '../../calendar/index.ts';
import { etaRule, teamClock } from './case-alerts.config.ts';

export interface Span {
  readonly from: Date;
  readonly to: Date;
}
export interface FigureItem {
  readonly team: string;
  readonly createdAt: Date;
  /** Every ETA it had, oldest first. */
  readonly etas: readonly { readonly eta: string; readonly setAt: Date }[];
  readonly doneAt: Date | null;
}

const within = (at: Date | null | undefined, w: Span) => !!at && at >= w.from && at < w.to;
const dayOf = (at: Date) => localDateIn(at, teamClock.timeZone);
const daysFrom = (from: Date, to: Date) => workingDaysBetween(dayOf(from), dayOf(to), teamClock.calendar);

/** The middle value; the mean of the two middle ones when the count is even. Null without values. */
export function median(values: readonly number[]): number | null {
  const s = [...values].sort((a, b) => a - b);
  const [low, high] = [s[Math.ceil(s.length / 2) - 1], s[Math.floor(s.length / 2)]];
  return low === undefined || high === undefined ? null : (low + high) / 2;
}

export function teamFigures(items: readonly FigureItem[], week: Span) {
  const toEta = items.flatMap((i) => {
    const first = i.etas[0];
    return first && within(first.setAt, week) ? [daysFrom(i.createdAt, first.setAt)] : [];
  });
  const done = items.filter((i) => within(i.doneAt, week));
  const promised = done.filter((i) => i.etas.length > 0);
  return {
    added: items.filter((i) => within(i.createdAt, week)).length,
    /** Items that got their first ETA this week: how long it took, and how many took longer than the rule allows. */
    etaSet: toEta.length,
    daysToEta: median(toEta),
    etaLate: toEta.filter((d) => d > etaRule.daysToSet).length,
    /** ETAs moved to a later day this week. */
    slips: items.flatMap((i) =>
      i.etas.filter((e, n) => within(e.setAt, week) && e.eta > (i.etas[n - 1]?.eta ?? e.eta)),
    ).length,
    done: done.length,
    /** Done by the FIRST date the team gave: a moved ETA does not make an item on time. */
    donePromised: promised.length,
    onTime: promised.filter((i) => i.doneAt && dayOf(i.doneAt) <= (i.etas[0]?.eta ?? '')).length,
  };
}

export interface FigureCase {
  readonly createdAt: Date;
  /** The first staff answer the client could see. */
  readonly answeredAt: Date | null;
  /** It had every triage fact when it was opened. */
  readonly complete: boolean;
}

export function caseFigures(
  cases: readonly FigureCase[],
  moves: readonly { readonly to: string; readonly from: string }[],
  week: Span,
) {
  const opened = cases.filter((c) => within(c.createdAt, week));
  const answered = cases.flatMap((c) =>
    c.answeredAt && within(c.answeredAt, week) ? [daysFrom(c.createdAt, c.answeredAt)] : [],
  );
  return {
    opened: opened.length,
    complete: opened.filter((c) => c.complete).length,
    answered: answered.length,
    daysToAnswer: median(answered),
    resolved: moves.filter((m) => m.to === 'resolved').length,
    reopened: moves.filter((m) => m.from === 'resolved' && m.to !== 'closed').length,
  };
}
