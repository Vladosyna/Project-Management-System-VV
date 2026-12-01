// forms.request.read — MI-1 (D-37): a store's Market Input form for staff. Every active field of the request's template,
// in order, with its current answer and whether it applies: a conditional field applies while the earlier field's
// current answer equals the named one, and then it is required. Progress is "x of y required" answered; the missing
// required fields are listed first for the form view. Read through ../repository.ts; queries run read-only.
import { z } from 'zod';
import { defineQuery, NotFound } from '../../kernel/index.ts';
import { formsPermissions } from '../permissions.ts';
import { currentAnswersOf, fieldsOfTemplate, requestWithTemplate } from '../repository.ts';

export const requestForm = defineQuery({
  name: 'forms.request.read',
  permission: formsPermissions.requestForm,
  input: z.object({ requestId: z.uuid() }),
  handle: async (ctx, i) => {
    const req = await requestWithTemplate(ctx.tx, i.requestId);
    if (!req) throw new NotFound('form_request', i.requestId);
    const fields = (await fieldsOfTemplate(ctx.tx, req.templateId)).filter((f) => f.archivedAt === null);
    const answers = new Map((await currentAnswersOf(ctx.tx, req.id)).map((a) => [a.fieldId, a]));
    const valueOf = new Map(fields.map((f) => [f.key, answers.get(f.id)?.value]));
    const rows = fields.map((f) => {
      const cond = f.condition as { field: string; equals: string } | null;
      const applies = cond === null || valueOf.get(cond.field) === cond.equals;
      const a = answers.get(f.id);
      return {
        key: f.key,
        section: f.section,
        labelEn: f.labelEn,
        labelZh: f.labelZh,
        type: f.type,
        requirement: f.requirement,
        answeredBy: f.answeredBy,
        options: f.options as string[] | null,
        condition: cond,
        guidanceEn: f.guidanceEn,
        guidanceZh: f.guidanceZh,
        dueOffset: f.dueOffset,
        applies,
        required: applies && f.requirement !== 'optional',
        answer: a ? { value: a.value, via: a.answeredVia, at: a.answeredAt.toISOString() } : null,
      };
    });
    const required = rows.filter((r) => r.required);
    return {
      id: req.id,
      siteId: req.siteId,
      status: req.status,
      dueOn: req.dueOn,
      revision: req.currentRevision,
      template: { name: req.templateName, version: req.templateVersion },
      progress: { answered: required.filter((r) => r.answer).length, required: required.length },
      missing: required.filter((r) => !r.answer).map((r) => r.key),
      fields: rows,
    };
  },
});
