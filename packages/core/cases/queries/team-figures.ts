// cases.teamFigures.read — domain/case-rules.md "Metrics": one week of the teams' work items (time to ETA, on time, slips)
// and of the cases (complete at opening, first answer, reopened). Staff only; per team, never per person.
import { z } from 'zod';
import { addDays, weekday } from '../../calendar/index.ts';
import { defineQuery } from '../../kernel/index.ts';
import { casesPermissions } from '../permissions.ts';
import { figuresData, WORK_ITEM_TEAMS } from '../repository.ts';
import { caseFigures, teamFigures as figuresOf } from '../rules/team-figures.ts';
import { missingFacts } from '../rules/triage.ts';

/** Midnight in the teams' time zone (teamClock: Shanghai, no summer time). */
const midnight = (day: string) => new Date(`${day}T00:00:00+08:00`);

export const teamFigures = defineQuery({
  name: 'cases.teamFigures.read',
  permission: casesPermissions.teamFigures,
  input: z.object({
    weekStart: z.iso.date().refine((d) => weekday(d) === 1, 'a week starts on a Monday'),
  }),
  handle: async (ctx, i) => {
    const week = { from: midnight(i.weekStart), to: midnight(addDays(i.weekStart, 7)) };
    const d = await figuresData(ctx.tx, week);
    const items = d.items.map((w) => ({
      team: w.team,
      createdAt: w.createdAt,
      etas: d.etas.filter((e) => e.workItemId === w.id),
      doneAt: d.done.find((x) => x.id === w.id)?.at ?? null,
    }));
    const cases = d.cases.map((c) => ({
      createdAt: c.createdAt,
      answeredAt: d.answers.find((a) => a.caseId === c.id)?.at ?? null,
      complete: d.opened.some((o) => o.id === c.id && missingFacts(o.facts, o.devices).length === 0),
    }));
    return {
      weekStart: i.weekStart,
      weekEnd: addDays(i.weekStart, 6),
      teams: WORK_ITEM_TEAMS.map((team) => ({
        team,
        ...figuresOf(
          items.filter((x) => x.team === team),
          week,
        ),
      })),
      cases: caseFigures(cases, d.moves, week),
    };
  },
});
