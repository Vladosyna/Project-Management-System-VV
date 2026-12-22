// forms.request.review — MI-6 (market-input-in-ocs.md §1): a PM or director accepts a submitted form, or returns it with
// what to fix, written under each question. The market reads those comments on its page; OCS sends nothing (rule 4). A
// person only: the comments go to the client.
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound, ValidationFailed } from '../../kernel/index.ts';
import { writeComments } from '../comments.ts';
import { formsPermissions } from '../permissions.ts';
import { lockRequest, markReviewed, setRequestStatus } from '../repository.ts';
import { isSubmitted } from '../revisions.ts';

export const reviewRequest = defineCommand({
  name: 'forms.request.review',
  permission: formsPermissions.reviewRequest,
  input: z.object({
    requestId: z.uuid(),
    decision: z.enum(['reviewed', 'returned']),
    /** To return: what to fix, per question. */
    toFix: z
      .array(z.object({ field: z.string().min(1).max(60), body: z.string().trim().min(1).max(2000) }))
      .max(100)
      .default([]),
  }),
  describe: (i) =>
    `${i.decision === 'reviewed' ? 'Accept' : 'Return'} the submitted form of request ${i.requestId}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined) throw new Forbidden('forms.request.review (a person, not an AI agent)');
    if ((i.decision === 'returned') !== i.toFix.length > 0)
      throw new ValidationFailed([
        { path: 'toFix', message: 'say what to fix when returning, and only then' },
      ]);
    const request = await lockRequest(ctx.tx, i.requestId);
    if (!request) throw new NotFound('form_request', i.requestId);
    if (!isSubmitted(request.status) || request.status === i.decision)
      throw new Conflict(`the form is ${request.status}`);
    await writeComments(ctx, request, 'vionvision', i.toFix);
    if (i.decision === 'reviewed') await markReviewed(ctx.tx, request.id, ctx.now);
    else await setRequestStatus(ctx.tx, request.id, 'returned');
    ctx.emit(
      'forms.request.reviewed',
      { requestId: request.id, decision: i.decision, revision: request.currentRevision },
      request.clientId,
    );
    return {
      result: { status: i.decision },
      audit: {
        objectType: 'form_request',
        objectId: request.id,
        clientId: request.clientId,
        before: { status: request.status },
        after: { status: i.decision, revision: request.currentRevision, toFix: i.toFix },
      },
    };
  },
});
