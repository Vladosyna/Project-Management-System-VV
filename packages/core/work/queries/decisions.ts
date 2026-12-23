// work.decision.list — I12 (D-58): open requests by due date, overdue marked; then the closed ones, latest first.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { workPermissions } from '../permissions.ts';
import { decisionRequests, listActiveStaff } from '../repository.ts';

export interface Decision {
  readonly id: string;
  readonly question: string;
  readonly context: string | null;
  readonly options: readonly string[];
  readonly clientCode: string | null;
  readonly siteId: string | null;
  readonly projectId: string | null;
  /** Null name: the person has left. */
  readonly decider: { readonly userId: string; readonly name: string | null };
  /** The signed-in person decides it. */
  readonly forMe: boolean;
  readonly askedBy: { readonly userId: string; readonly name: string | null };
  readonly due: string;
  readonly overdue: boolean;
  readonly status: 'open' | 'decided' | 'withdrawn';
  readonly answer: string | null;
  readonly reason: string | null;
  readonly closedOn: string | null;
}

export const decisions = defineQuery({
  name: 'work.decision.list',
  permission: workPermissions.decisions,
  input: z.object({ mine: z.boolean().optional() }),
  handle: async (ctx, i): Promise<Decision[]> => {
    const today = ctx.now.toISOString().slice(0, 10);
    const names = new Map((await listActiveStaff(ctx.tx)).map((s) => [s.id, s.name]));
    const person = (userId: string) => ({ userId, name: names.get(userId) ?? null });
    return (await decisionRequests(ctx.tx, i.mine ? ctx.actor.id : undefined)).map(
      ({ d, clientCode, projectId }) => ({
        id: d.id,
        question: d.question,
        context: d.context,
        options: d.options,
        clientCode,
        siteId: d.siteId,
        projectId,
        decider: person(d.deciderId),
        forMe: d.deciderId === ctx.actor.id,
        askedBy: person(d.askedBy),
        due: d.due,
        overdue: d.status === 'open' && d.due < today,
        status: d.status,
        answer: d.answer,
        reason: d.reason,
        closedOn: d.closedAt?.toISOString().slice(0, 10) ?? null,
      }),
    );
  },
});
