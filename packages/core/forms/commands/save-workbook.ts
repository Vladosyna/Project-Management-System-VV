// forms.marketWorkbook.save — MI-6 (E10, D-37 decision 2): saves on one store's form the answers a person ticked from a
// workbook the market returned (forms.marketWorkbook.compare). They are kept as "from an Excel file", with the file's
// name as the reason. An answer that changed since the comparison refuses the whole store, so nothing newer is lost.
// The market's "later, does not block" waits for a PM as on the link (D-70 (2)). A person only.
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound, ValidationFailed } from '../../kernel/index.ts';
import { checkAnswers, writeAnswers } from '../answers.ts';
import { awaitingAgreement } from '../checklist.ts';
import { formsPermissions } from '../permissions.ts';
import { currentAnswersOf, fieldsOfTemplate, lockRequest } from '../repository.ts';

export const saveWorkbook = defineCommand({
  name: 'forms.marketWorkbook.save',
  permission: formsPermissions.saveWorkbook,
  input: z.object({
    requestId: z.uuid(),
    fileName: z.string().trim().min(1).max(200),
    /** `was`: the current answer the person saw in the comparison; null for none. */
    answers: z
      .array(z.object({ field: z.string().min(1).max(60), value: z.unknown(), was: z.unknown() }))
      .min(1)
      .max(300),
  }),
  describe: (i) => `Save ${String(i.answers.length)} answer(s) from ${i.fileName} on request ${i.requestId}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden('forms.marketWorkbook.save (a person; an AI agent proposes answers, D-56 (2))');
    const request = await lockRequest(ctx.tx, i.requestId);
    if (!request) throw new NotFound('form_request', i.requestId);
    const fields = (await fieldsOfTemplate(ctx.tx, request.templateId, request.siteId)).filter(
      (f) => f.archivedAt === null && f.answeredBy === 'market',
    );
    const { valid, issues } = checkAnswers(fields, i.answers);
    if (issues.length > 0) throw new ValidationFailed(issues);
    const current = new Map((await currentAnswersOf(ctx.tx, request.id)).map((a) => [a.fieldId, a.value]));
    const seen = new Map(i.answers.map((a) => [a.field, a.was ?? null]));
    const moved = valid.filter(
      (a) => !isDeepStrictEqual(current.get(a.field.id) ?? null, seen.get(a.field.key) ?? null),
    );
    if (moved.length > 0)
      throw new Conflict(`changed since the comparison: ${moved.map((a) => a.field.key).join(', ')}`);
    const answers = valid.map((a) =>
      a.field.type === 'checklist_item' ? { ...a, value: awaitingAgreement(a.value) } : a,
    );
    const { changed, superseded, next } = await writeAnswers(
      ctx,
      request,
      answers,
      'excel',
      `from the file ${i.fileName}`,
    );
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
        after: {
          status: next,
          fileName: i.fileName,
          answers: changed.map((a) => ({ field: a.field.key, value: a.value })),
        },
      },
    };
  },
});
