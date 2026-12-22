// forms.request.read — MI-1 (D-37): a store's Market Input form for staff. Every active field of the request's
// template, in order, with its current answer and whether it applies: a conditional field applies while the earlier
// field applies and its current answer equals the named one (a chain), and then it is required. Progress is "x of y
// required" answered; the missing required fields are listed first. TBC and an attachment "to be provided" are not
// answers yet: they count as missing and are also listed apart, for chasing (Vlad, 1 Dec on PR 255). Read-only.
import { z } from 'zod';
import { defineQuery, NotFound } from '../../kernel/index.ts';
import { formsPermissions } from '../permissions.ts';
import { currentAnswersOf, fieldsOfTemplate, requestWithTemplate } from '../repository.ts';

/** TBC, an attachment slot "to be provided", or a checklist item that comes later and blocks: not an answer yet. */
const isPending = (v: unknown) =>
  v === 'tbc' ||
  (typeof v === 'object' &&
    v !== null &&
    ((v as { status?: unknown }).status === 'to_be_provided' ||
      (v as { later?: { blocks?: unknown } }).later?.blocks === true));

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
    const applied = new Map<string, boolean>(); // in template order: a condition always names an earlier field
    const rows = fields.map((f) => {
      const cond = f.condition as { field: string; equals: string } | null;
      const applies =
        cond === null || (applied.get(cond.field) === true && valueOf.get(cond.field) === cond.equals);
      applied.set(f.key, applies);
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
        pending: a !== undefined && isPending(a.value),
        answer: a ? { value: a.value, via: a.answeredVia, at: a.answeredAt.toISOString() } : null,
      };
    });
    const required = rows.filter((r) => r.required);
    const done = (r: (typeof rows)[number]) => r.answer !== null && !r.pending;
    const tbc = rows.filter((r) => r.applies && r.pending).map((r) => r.key);
    return {
      id: req.id,
      siteId: req.siteId,
      status: req.status,
      dueOn: req.dueOn,
      revision: req.currentRevision,
      template: { name: req.templateName, version: req.templateVersion },
      progress: { answered: required.filter(done).length, required: required.length, tbc: tbc.length },
      missing: required.filter((r) => !done(r)).map((r) => r.key),
      tbc,
      fields: rows,
    };
  },
});
