// forms.comment.add and forms.marketComment.add — MI-5 (D-37): a comment under a question of a store's form, from
// Vionvision to the market or back. The market reads it on its page; OCS sends nothing (rule 4). Staff's is written for
// the client, so by a person only.
import { z } from 'zod';
import { defineCommand, Forbidden, NotFound, type CommandContext } from '../../kernel/index.ts';
import { writeComments } from '../comments.ts';
import { formsPermissions } from '../permissions.ts';
import { lockRequest } from '../repository.ts';

const input = z.object({
  requestId: z.uuid(),
  field: z.string().min(1).max(60),
  body: z.string().trim().min(1).max(2000),
});

async function add(ctx: CommandContext, i: z.output<typeof input>, side: 'market' | 'vionvision') {
  const request = await lockRequest(ctx.tx, i.requestId);
  if (!request) throw new NotFound('form_request', i.requestId);
  const [row] = await writeComments(ctx, request, side, [i]);
  if (!row) throw new NotFound('form_field', i.field);
  ctx.emit('forms.comment.added', { requestId: request.id, field: i.field, side }, request.clientId);
  return {
    result: { id: row.id },
    audit: {
      objectType: 'form_comment',
      objectId: row.id,
      clientId: request.clientId,
      before: null,
      after: row,
    },
  };
}

export const addFormComment = defineCommand({
  name: 'forms.comment.add',
  permission: formsPermissions.addFormComment,
  input,
  describe: (i) => `Comment to the market on ${i.field} of request ${i.requestId}`,
  handle: (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden(
        'forms.comment.add (an AI agent proposes it with work.proposal.create; a person accepts)',
      );
    return add(ctx, i, 'vionvision');
  },
});

export const addMarketComment = defineCommand({
  name: 'forms.marketComment.add',
  permission: formsPermissions.addMarketComment,
  input,
  describe: (i) => `Market comments on ${i.field} of request ${i.requestId}`,
  handle: (ctx, i) => add(ctx, i, 'market'),
});
