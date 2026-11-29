// cases.clientComment.add — D-53: a client user writes in the thread of its own client-visible case that is not closed;
// the comment is shown to the client and to staff at once. RLS (0038) enforces the same: own client, as itself,
// `client` audience. OCS sends nothing outside OCS (CLAUDE.md §3 rule 4): staff see it in OCS.
import { z } from 'zod';
import { defineCommand, NotFound, RuleViolation } from '../../kernel/index.ts';
import { casesPermissions } from '../permissions.ts';
import { caseById, insertComment } from '../repository.ts';

export const clientCaseComment = defineCommand({
  name: 'cases.clientComment.add',
  permission: casesPermissions.clientCaseComment,
  input: z.object({ caseId: z.uuid(), body: z.string().trim().min(1).max(10_000) }),
  describe: (i) => `Client comment on case ${i.caseId}`,
  handle: async (ctx, i) => {
    const c = await caseById(ctx.tx, i.caseId); // RLS: only the client's own client-visible cases
    if (!c) throw new NotFound('case', i.caseId);
    if (c.status === 'closed') throw new RuleViolation('D-53', 'the case is closed; open a new request');
    const row = {
      id: ctx.newId(),
      clientId: c.clientId,
      caseId: c.id,
      authorId: ctx.actor.id,
      authorKind: 'client' as const,
      teamLabel: null,
      body: i.body,
      audience: 'client' as const,
      createdAt: ctx.now,
    };
    await insertComment(ctx.tx, row);
    ctx.emit('cases.comment.added', { caseId: c.id, commentId: row.id, audience: 'client' }, c.clientId);
    return {
      result: { id: row.id },
      audit: { objectType: 'case_comment', objectId: row.id, clientId: c.clientId, before: null, after: row },
    };
  },
});
