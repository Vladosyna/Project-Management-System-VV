// cases.case.close — E6 AC5 / case-rules "Closing": a resolved case closes only with its root cause, category and fix
// type (release, configuration, on site, client side, no change) and the linked change if there is one. Every work item
// must be finished (done or rejected) first. A closed case is final; a new problem is a new case.
import { z } from 'zod';
import { defineCommand, NotFound, RuleViolation } from '../../kernel/index.ts';
import { casesPermissions } from '../permissions.ts';
import { lockCase, updateCase, workItemsOf } from '../repository.ts';

const text = (max: number) => z.string().trim().min(1).max(max);

export const closeCase = defineCommand({
  name: 'cases.case.close',
  permission: casesPermissions.closeCase,
  input: z.object({
    caseId: z.uuid(),
    rootCause: text(2_000),
    category: text(100),
    fixType: z.enum(['release', 'configuration', 'on_site', 'client_side', 'no_change']),
    linkedChange: text(500).optional(),
  }),
  describe: (i) => `Close case ${i.caseId}`,
  handle: async (ctx, i) => {
    const c = await lockCase(ctx.tx, i.caseId);
    if (!c) throw new NotFound('case', i.caseId);
    if (c.status !== 'resolved') throw new RuleViolation('case-rules Closing', 'only a resolved case closes');
    const open = (await workItemsOf(ctx.tx, c.id)).filter(
      (w) => w.status !== 'done' && w.status !== 'rejected',
    );
    if (open.length > 0)
      throw new RuleViolation('case-rules Closing', `${String(open.length)} work item(s) still open`);
    const after = {
      status: 'closed' as const,
      rootCause: i.rootCause,
      category: i.category,
      fixType: i.fixType,
      linkedChange: i.linkedChange ?? null,
      closedAt: ctx.now,
    };
    await updateCase(ctx.tx, c.id, after);
    ctx.emit('cases.case.closed', { caseId: c.id, fixType: i.fixType }, c.clientId);
    return {
      result: { id: c.id, status: 'closed' as const },
      audit: {
        objectType: 'case',
        objectId: c.id,
        clientId: c.clientId,
        before: { status: c.status },
        after,
      },
    };
  },
});
