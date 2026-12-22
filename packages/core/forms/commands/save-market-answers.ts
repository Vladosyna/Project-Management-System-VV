// forms.marketAnswer.save — MI-5 (D-37 decision 1): a named person of the market saves answers on one store's form through
// the link. Same checks and history as the staff's (forms.answer.save). `onlyEmpty` is for "fill for all open stores": a
// question that already has another answer is left alone and named in the result, never overwritten. "Later, does not
// block" waits for the PM's agreement (D-70 (2)): until then it blocks.
import { z } from 'zod';
import { defineCommand, NotFound, ValidationFailed } from '../../kernel/index.ts';
import { checkAnswers, writeAnswers } from '../answers.ts';
import { awaitingAgreement } from '../checklist.ts';
import { overrideOf } from '../overrides.ts';
import { formsPermissions } from '../permissions.ts';
import { currentAnswersOf, lockRequest, marketFields, marketSettings } from '../repository.ts';

export const saveMarketAnswers = defineCommand({
  name: 'forms.marketAnswer.save',
  permission: formsPermissions.saveMarketAnswers,
  input: z.object({
    requestId: z.uuid(),
    answers: z
      .array(z.object({ field: z.string().min(1).max(60), value: z.unknown() }))
      .min(1)
      .max(100),
    /** Why it changed after the form was submitted; optional for the market (D-37 decision 5). */
    reason: z.string().trim().min(1).max(1000).optional(),
    onlyEmpty: z.boolean().default(false),
  }),
  describe: (i) => `Market saves ${String(i.answers.length)} answer(s) on request ${i.requestId}`,
  handle: async (ctx, i) => {
    const request = await lockRequest(ctx.tx, i.requestId);
    if (!request) throw new NotFound('form_request', i.requestId);
    const settings = await marketSettings(ctx.tx);
    // A question switched off for the store is not part of its form.
    const fields = (await marketFields(ctx.tx, request.templateId, request.siteId)).filter(
      (f) => overrideOf(f.id, request.siteId, settings)?.action !== 'disable',
    );
    const { valid, issues } = checkAnswers(fields, i.answers);
    if (issues.length > 0) throw new ValidationFailed(issues);
    const answered = new Set((await currentAnswersOf(ctx.tx, request.id)).map((a) => a.fieldId));
    const kept = i.onlyEmpty ? valid.filter((a) => answered.has(a.field.id)) : [];
    const toWrite = valid
      .filter((a) => !kept.includes(a))
      .map((a) => (a.field.type === 'checklist_item' ? { ...a, value: awaitingAgreement(a.value) } : a));
    const { changed, superseded, next } = await writeAnswers(ctx, request, toWrite, 'link', i.reason);
    if (changed.length > 0)
      ctx.emit(
        'forms.answers.saved',
        { requestId: request.id, fields: changed.map((a) => a.field.key) },
        request.clientId,
      );
    return {
      result: { saved: changed.length, kept: kept.map((a) => a.field.key), status: next },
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
