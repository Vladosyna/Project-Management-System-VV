// forms.answer.save — MI-1b (D-37 §1): save answers on a store's Market Input form, as staff. Per field the current answer
// is superseded, then the new one inserted, in one command and one audit event; superseded answers stay as history.
// A value equal to the current one is not saved again. Values are checked against the field's type and options.
// A first answer moves the request from not started to in progress; a change after submission (submitted or reviewed)
// sets it to changed, review needed (Vlad on #161, MI revisions). An AI agent's answer is a proposal (D-37 channel 3);
// how a proposal is stored next to the current answer is open with Vlad, so an agent is refused for now.
import { z } from 'zod';
import { defineCommand, Forbidden, NotFound, ValidationFailed } from '../../kernel/index.ts';
import { formsPermissions } from '../permissions.ts';
import {
  currentAnswersOf,
  fieldsOfTemplate,
  insertAnswers,
  lockRequest,
  setRequestStatus,
  supersedeAnswers,
} from '../repository.ts';

const line = z.string().trim().min(1).max(2000);
const date = z.iso.date();
/** The value each field type accepts (form_field.type, 0028). */
const VALUE: Record<string, z.ZodType> = {
  text: line,
  email: z.email(),
  date,
  date_window: z.object({ from: date, to: date, note: line.optional() }),
  number: z.number().min(0),
  yes_no_tbc: z.enum(['yes', 'no', 'tbc']),
  attachment_slot: z.object({
    status: z.enum(['included', 'not_included', 'to_be_provided']),
    note: line.optional(),
  }),
  checklist_item: z.object({ done: z.boolean(), evidence: line.optional() }),
};

export const saveAnswers = defineCommand({
  name: 'forms.answer.save',
  permission: formsPermissions.saveAnswers,
  input: z.object({
    requestId: z.uuid(),
    answers: z
      .array(z.object({ field: z.string().min(1).max(60), value: z.unknown() }))
      .min(1)
      .max(300),
  }),
  describe: (i) => `Save ${String(i.answers.length)} answer(s) on Market Input request ${i.requestId}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden('forms.answer.save (an AI agent proposes answers; not stored yet, D-37 channel 3)');
    const request = await lockRequest(ctx.tx, i.requestId);
    if (!request) throw new NotFound('form_request', i.requestId);
    const fields = new Map((await fieldsOfTemplate(ctx.tx, request.templateId)).map((f) => [f.key, f]));
    const issues: { path: string; message: string }[] = [];
    const valid = i.answers.flatMap((a, n) => {
      const field = fields.get(a.field);
      const schema = field
        ? field.type === 'enum'
          ? z.enum(field.options as [string, ...string[]])
          : VALUE[field.type]
        : undefined;
      const parsed = schema?.safeParse(a.value);
      if (!field || !parsed?.success) {
        issues.push({
          path: `answers.${String(n)}`,
          message: field ? `not a valid ${field.type}` : 'no such field',
        });
        return [];
      }
      return [{ field, value: parsed.data }];
    });
    if (issues.length > 0) throw new ValidationFailed(issues);
    const current = new Map((await currentAnswersOf(ctx.tx, request.id)).map((a) => [a.fieldId, a]));
    const changed = valid.filter(
      (a) => JSON.stringify(current.get(a.field.id)?.value) !== JSON.stringify(a.value),
    );
    const superseded = changed.flatMap((a) => current.get(a.field.id)?.id ?? []);
    await supersedeAnswers(ctx.tx, superseded, ctx.now);
    await insertAnswers(
      ctx.tx,
      changed.map((a) => ({
        id: ctx.newId(),
        clientId: request.clientId,
        requestId: request.id,
        fieldId: a.field.id,
        value: a.value,
        answeredBy: ctx.actor.id,
        answeredVia: 'staff' as const,
        answeredAt: ctx.now,
      })),
    );
    const next =
      changed.length === 0
        ? request.status
        : request.status === 'not_started'
          ? 'in_progress'
          : request.status === 'submitted' || request.status === 'reviewed'
            ? 'changed_review_needed'
            : request.status;
    if (next !== request.status) await setRequestStatus(ctx.tx, request.id, next);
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
