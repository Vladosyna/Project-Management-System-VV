// forms.market.submit — MI-5, MI-6 (D-37 decision 5): a named person of the market submits a store's form, once every
// required question is answered. The answers are frozen as a revision and the PM reviews them; a returned form is
// submitted again.
import { z } from 'zod';
import { Conflict, defineCommand, NotFound, RuleViolation } from '../../kernel/index.ts';
import { marketFormOf } from '../market-form.ts';
import { formsPermissions } from '../permissions.ts';
import { lockRequest, marketSettings } from '../repository.ts';
import { freezeRevision } from '../revisions.ts';

export const submitMarketForm = defineCommand({
  name: 'forms.market.submit',
  permission: formsPermissions.submitMarketForm,
  input: z.object({ requestId: z.uuid() }),
  describe: (i) => `Market submits request ${i.requestId}`,
  handle: async (ctx, i) => {
    const request = await lockRequest(ctx.tx, i.requestId);
    if (!request) throw new NotFound('form_request', i.requestId);
    const form = await marketFormOf(ctx.tx, request, await marketSettings(ctx.tx));
    if (form.fields.length === 0) throw new NotFound('form_request', i.requestId);
    if (form.submitted) throw new Conflict('the form is submitted already');
    if (form.toSubmit.length > 0)
      throw new RuleViolation('D-37, MI-6', `required answers are missing: ${form.toSubmit.join(', ')}`);
    const revision = await freezeRevision(ctx, request, 'link', 'submitted');
    ctx.emit('forms.request.submitted', { requestId: request.id, revision }, request.clientId);
    return {
      result: { status: 'submitted' as const, revision },
      audit: {
        objectType: 'form_request',
        objectId: request.id,
        clientId: request.clientId,
        before: { status: request.status, revision: request.currentRevision },
        after: { status: 'submitted', revision },
      },
    };
  },
});
