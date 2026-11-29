// cases.caseComment.add — D-53 (E6 AC3): a staff comment in the case thread, under a team label. It is internal until a
// delivery person publishes it to the client (cases.caseComment.publish); R&D asks and answers here, through delivery.
import { z } from 'zod';
import { defineCommand, NotFound } from '../../kernel/index.ts';
import { casesPermissions } from '../permissions.ts';
import { caseById, insertComment, TEAM_LABELS } from '../repository.ts';

export const addCaseComment = defineCommand({
  name: 'cases.caseComment.add',
  permission: casesPermissions.addCaseComment,
  input: z.object({
    caseId: z.uuid(),
    team: z.enum(TEAM_LABELS),
    body: z.string().trim().min(1).max(10_000),
  }),
  describe: (i) => `Comment on case ${i.caseId} as ${i.team}`,
  handle: async (ctx, i) => {
    const c = await caseById(ctx.tx, i.caseId);
    if (!c) throw new NotFound('case', i.caseId);
    const row = {
      id: ctx.newId(),
      clientId: c.clientId,
      caseId: c.id,
      authorId: ctx.actor.id,
      authorKind: 'staff' as const,
      teamLabel: i.team,
      body: i.body,
      audience: 'internal' as const,
      createdAt: ctx.now,
    };
    await insertComment(ctx.tx, row);
    ctx.emit('cases.comment.added', { caseId: c.id, commentId: row.id, audience: 'internal' }, c.clientId);
    return {
      result: { id: row.id },
      audit: { objectType: 'case_comment', objectId: row.id, clientId: c.clientId, before: null, after: row },
    };
  },
});
