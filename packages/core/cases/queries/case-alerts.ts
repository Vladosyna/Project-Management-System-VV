// cases.alerts.read — the hourly alert run (domain/rules.md R17–R20, R30): the cases of a store that are open or were closed in
// the last week, with the alerts due now and the refs of alerts that are over. An action belongs to a store, so a case
// without one is only counted. The system actor only.
import { z } from 'zod';
import { calendarOfCountry } from '../../calendar/index.ts';
import { defineQuery } from '../../kernel/index.ts';
import { casesPermissions } from '../permissions.ts';
import { caseNumber, casesForAlerts, workItemNumber } from '../repository.ts';
import {
  etaMissing,
  etaPassed,
  notTriaged,
  replyOverdue,
  updateOverdue,
  waitingForReply,
} from '../rules/case-alerts.ts';
import { clientUpdateRule, etaRule, replyRule, triageRule } from '../rules/case-alerts.config.ts';

export interface CaseAlert {
  readonly rule: 'R17' | 'R18' | 'R19' | 'R20' | 'R30';
  readonly ref: string;
  readonly siteId: string;
  readonly ownerId: string;
  readonly level: 'P0' | 'P1';
  /** What it is about, e.g. "CS-0012 Counts drop at night" or "ALG-0003 Fix the counter (CS-0012)". */
  readonly about: string;
  /** R19: the ETA that passed. */
  readonly eta?: string;
}

export const caseAlerts = defineQuery({
  name: 'cases.alerts.read',
  permission: casesPermissions.caseAlerts,
  input: z.object({}),
  handle: async (ctx) => {
    const { cases, items, etas, accepted, updates, letters } = await casesForAlerts(
      ctx.tx,
      new Date(ctx.now.getTime() - 7 * 86_400_000),
    );
    const due: CaseAlert[] = [];
    const over: string[] = [];
    let withoutStore = 0;
    const say = (on: boolean, alert: CaseAlert) => {
      if (on) due.push(alert);
      else over.push(alert.ref);
    };
    for (const { c, countryCode } of cases) {
      const { siteId } = c;
      if (siteId === null || countryCode === null) {
        withoutStore += 1;
        continue;
      }
      const about = `${caseNumber(c.number)} ${c.title}`;
      const mine = { siteId, ownerId: c.ownerId, about };
      const { level } = triageRule;
      say(notTriaged(c, ctx.now), { ...mine, rule: 'R17', ref: `R17:${c.id}`, level });

      // One episode per update given: the ref names the update that is too old.
      const given = updates.filter((u) => u.caseId === c.id).map((u) => u.at ?? c.createdAt);
      const moments = [c.createdAt, ...given].sort((a, b) => a.getTime() - b.getTime());
      moments.forEach((at, n) => {
        const last = n === moments.length - 1;
        const late = last && updateOverdue(c, at, ctx.now, calendarOfCountry(countryCode));
        const ref = `R20:${c.id}:${at.toISOString()}`;
        say(late, { ...mine, rule: 'R20', ref, level: clientUpdateRule.level });
      });

      // The ref names the letter, so that it stays the same when the letter is moved to another case.
      const mail = letters.filter((m) => m.caseId === c.id);
      const waiting = c.status === 'closed' ? [] : waitingForReply(mail);
      for (const m of mail) {
        const late = waiting.includes(m) && replyOverdue(m.sentAt, ctx.now, calendarOfCountry(countryCode));
        say(late, { ...mine, rule: 'R30', ref: `R30:${m.id}`, level: replyRule.level });
      }

      for (const w of items.filter((x) => x.caseId === c.id)) {
        const open = w.status !== 'done' && w.status !== 'rejected' && c.status !== 'closed';
        const item = {
          siteId,
          ownerId: w.ownerId ?? c.ownerId,
          about: `${workItemNumber(w.team, w.number)} ${w.title} (${caseNumber(c.number)})`,
          level: etaRule.level,
        };
        // An item created with an owner is assigned from the start; another counts from its acceptance.
        const since = w.ownerId ? w.createdAt : (accepted.find((a) => a.workItemId === w.id)?.at ?? null);
        const noEta = open && etaMissing({ eta: w.eta, since }, ctx.now);
        say(noEta, { ...item, rule: 'R18', ref: `R18:${w.id}` });
        const had = etas.filter((e) => e.workItemId === w.id).map((e) => e.eta);
        for (const eta of new Set(had)) {
          const late = open && eta === w.eta && etaPassed(eta, ctx.now);
          const alert = { ...item, rule: 'R19' as const, ref: `R19:${w.id}:${eta}`, eta };
          say(late, alert);
          const owner = { ownerId: c.ownerId, ref: `${alert.ref}:owner` };
          const slipped = late && had.length >= etaRule.tellCaseOwnerFromSlip;
          say(slipped && item.ownerId !== c.ownerId, { ...alert, ...owner });
        }
      }
    }
    return { due, over, withoutStore };
  },
});
