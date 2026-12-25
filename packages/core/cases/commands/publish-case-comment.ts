// cases.caseComment.publish — D-53 / case-rules "Visibility": a delivery person publishes a staff or R&D comment to
// the client, under its team name. Only on a client-visible case; publishing twice is refused; never undone (the
// client may have read it). A synced ticket comment (D-52 §5.6) is published the same way.
import { z } from 'zod';
import { defineCommand, NotFound, RuleViolation } from '../../kernel/index.ts';
import { refusePartnerName } from '../../org/index.ts';
import { casesPermissions } from '../permissions.ts';
import { caseById, lockComment, publishComment } from '../repository.ts';

export const publishCaseComment = defineCommand({
  name: 'cases.caseComment.publish',
  permission: casesPermissions.publishCaseComment,
  input: z.object({ commentId: z.uuid() }),
  describe: (i) => `Publish comment ${i.commentId} to the client`,
  handle: async (ctx, i) => {
    const comment = await lockComment(ctx.tx, i.commentId);
    if (!comment) throw new NotFound('case_comment', i.commentId);
    if (comment.audience === 'client') throw new RuleViolation('D-53', 'already shown to the client');
    const c = await caseById(ctx.tx, comment.caseId);
    if (c?.visibility !== 'client')
      throw new RuleViolation('D-53', 'open the case to the client first (client-facing title)');
    await refusePartnerName(ctx.tx, comment.body);
    await publishComment(ctx.tx, comment.id, ctx.actor.id, ctx.now);
    ctx.emit('cases.comment.published', { caseId: comment.caseId, commentId: comment.id }, comment.clientId);
    return {
      result: { id: comment.id },
      audit: {
        objectType: 'case_comment',
        objectId: comment.id,
        clientId: comment.clientId,
        before: { audience: 'internal' },
        after: { audience: 'client', publishedBy: ctx.actor.id },
      },
    };
  },
});
