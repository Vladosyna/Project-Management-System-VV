// forms.answer.save — MI-1b (D-37 §1): save answers on a store's Market Input form, as staff. Per field the current answer
// is superseded, then the new one inserted, in one command and one audit event; superseded answers stay as history.
// A value equal to the current one is not saved again. Values are checked against the field's type and options.
// A first answer moves the request from not started to in progress; a change after submission needs a reason, is frozen
// as a revision and sets it to changed, review needed (D-37 decision 5). An AI agent proposes instead (forms.answer.propose,
// D-56 (2)), so an agent is refused here.
import { z } from 'zod';
import { defineCommand, Forbidden, NotFound, ValidationFailed } from '../../kernel/index.ts';
import { checkAnswers, writeAnswers } from '../answers.ts';
import { formsPermissions } from '../permissions.ts';
import { fieldsOfTemplate, lockRequest } from '../repository.ts';

export const saveAnswers = defineCommand({
  name: 'forms.answer.save',
  permission: formsPermissions.saveAnswers,
  input: z.object({
    requestId: z.uuid(),
    answers: z
      .array(z.object({ field: z.string().min(1).max(60), value: z.unknown() }))
      .min(1)
      .max(300),
    /** Why it changed after the form was submitted: required then (D-37 decision 5). */
    reason: z.string().trim().min(1).max(1000).optional(),
  }),
  describe: (i) => `Save ${String(i.answers.length)} answer(s) on Market Input request ${i.requestId}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden('forms.answer.save (an AI agent proposes answers: forms.answer.propose, D-56 (2))');
    const request = await lockRequest(ctx.tx, i.requestId);
    if (!request) throw new NotFound('form_request', i.requestId);
    const { valid, issues } = checkAnswers(
      await fieldsOfTemplate(ctx.tx, request.templateId, request.siteId),
      i.answers,
    );
    if (issues.length > 0) throw new ValidationFailed(issues);
    const { changed, superseded, next } = await writeAnswers(ctx, request, valid, 'staff', i.reason);
    ctx.emit(
      'forms.answers.saved',
      { requestId: request.id, fields: changed.map((a) => a.field.key) },
      request.clientId,
    );
    return {
      result: { saved: changed.length },
      audit: {
        objectType: 'form_request',
        objectId: request.id,
        clientId: request.clientId,
        before: { status: request.status, superseded },
        after: { status: next, answers: changed.map((a) => ({ field: a.field.key, value: a.value })) },
      },
    };
  },
});
