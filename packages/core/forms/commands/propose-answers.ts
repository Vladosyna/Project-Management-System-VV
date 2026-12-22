// forms.answer.propose — D-56 (2), D-37 channel 3: an AI agent proposes answers on a store's Market Input form from a
// source message (mail, WhatsApp or a file). Each one is checked like a staff answer and stored as an open proposal in
// form_answer_proposal, never as the current answer; a person decides it (forms.proposal.decide). An AI agent only:
// a person saves answers directly (forms.answer.save). An answer equal to the current one is not stored (D-69 (4)): the
// audit names it.
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { defineCommand, Forbidden, NotFound, ValidationFailed } from '../../kernel/index.ts';
import { checkAnswers } from '../answers.ts';
import { formsPermissions } from '../permissions.ts';
import { fieldsOfTemplate, currentAnswersOf, insertProposals, lockRequest } from '../repository.ts';

export const proposeAnswers = defineCommand({
  name: 'forms.answer.propose',
  permission: formsPermissions.proposeAnswers,
  input: z.object({
    requestId: z.uuid(),
    answers: z
      .array(z.object({ field: z.string().min(1).max(60), value: z.unknown() }))
      .min(1)
      .max(300),
    /** The message the answers were read from: a mail Message-ID, a WhatsApp message id or a file reference. */
    sourceMessage: z.string().trim().min(1).max(500),
  }),
  describe: (i) => `Propose ${String(i.answers.length)} answer(s) on Market Input request ${i.requestId}`,
  handle: async (ctx, i) => {
    const agent = ctx.actor.via;
    if (agent === undefined)
      throw new Forbidden('forms.answer.propose (an AI agent; a person saves answers: forms.answer.save)');
    const request = await lockRequest(ctx.tx, i.requestId);
    if (!request) throw new NotFound('form_request', i.requestId);
    const { valid, issues } = checkAnswers(
      await fieldsOfTemplate(ctx.tx, request.templateId, request.siteId),
      i.answers,
    );
    if (issues.length > 0) throw new ValidationFailed(issues);
    const current = new Map((await currentAnswersOf(ctx.tx, request.id)).map((a) => [a.fieldId, a.value]));
    const isRecorded = (a: (typeof valid)[number]) =>
      current.has(a.field.id) && isDeepStrictEqual(current.get(a.field.id), a.value);
    const alreadyRecorded = valid.filter(isRecorded).map((a) => a.field.key);
    const fresh = valid.filter((a) => !isRecorded(a));
    const rows = fresh.map((a) => ({
      id: ctx.newId(),
      clientId: request.clientId,
      requestId: request.id,
      fieldId: a.field.id,
      value: a.value,
      sourceMessage: i.sourceMessage,
      agent,
      proposedBy: ctx.actor.id,
      proposedAt: ctx.now,
    }));
    if (rows.length > 0) await insertProposals(ctx.tx, rows);
    const proposed = fresh.map((a) => ({ field: a.field.key, value: a.value }));
    if (rows.length > 0)
      ctx.emit(
        'forms.answers.proposed',
        { requestId: request.id, fields: proposed.map((p) => p.field) },
        request.clientId,
      );
    return {
      result: { ids: rows.map((r) => r.id), alreadyRecorded },
      audit: {
        objectType: 'form_request',
        objectId: request.id,
        clientId: request.clientId,
        before: null,
        after: { agent, sourceMessage: i.sourceMessage, proposed, alreadyRecorded },
      },
    };
  },
});
