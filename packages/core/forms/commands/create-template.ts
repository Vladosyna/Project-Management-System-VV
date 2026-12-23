// forms.template.create — MI-1 (D-37 §1): a director or the sponsor creates a Market Input template version with its
// fields (one row each, in order). Scope as gate templates (D-32): base (no client), or a client's, optionally narrowed
// to a programme or a country. A new version never rewrites answers already given (answers point at field rows).
// A person only: configuration is never an AI proposal.
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound, RuleViolation } from '../../kernel/index.ts';
import { formsPermissions } from '../permissions.ts';
import { insertTemplate, scopeOf, templateNamed } from '../repository.ts';

const text = (max: number) => z.string().trim().min(1).max(max);
const field = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]{0,59}$/),
  section: z.string().regex(/^[A-C][0-9]{0,2}$/),
  labelEn: text(300),
  labelZh: text(300),
  type: z.enum([
    'text',
    'email',
    'date',
    'date_window',
    'number',
    'enum',
    'yes_no_tbc',
    'attachment_slot',
    'checklist_item',
  ]),
  requirement: z.enum(['required', 'optional', 'conditional']),
  answeredBy: z.enum(['market', 'vionvision']),
  options: z.array(text(200)).min(1).max(50).optional(),
  /** A conditional field applies when an earlier field has this answer (e.g. PoE = yes → switch model). */
  condition: z.object({ field: z.string(), equals: text(200) }).optional(),
  guidanceEn: text(2000).optional(),
  guidanceZh: text(2000).optional(),
  dueOffset: z.enum(['d_minus_20', 'd_minus_2', 'before_calibration']).optional(),
});

export const createTemplate = defineCommand({
  name: 'forms.template.create',
  permission: formsPermissions.createTemplate,
  input: z
    .object({
      name: text(200),
      version: z.number().int().min(1).max(1000),
      clientId: z.uuid().optional(),
      programmeId: z.uuid().optional(),
      countryCode: z
        .string()
        .regex(/^[A-Z]{2}$/)
        .optional(),
      fields: z.array(field).min(1).max(300),
    })
    .superRefine((i, ctx) => {
      if (!i.clientId && (i.programmeId || i.countryCode))
        ctx.addIssue({
          code: 'custom',
          path: ['clientId'],
          message: 'a programme or country needs a client',
        });
      const seen = new Set<string>();
      i.fields.forEach((f, n) => {
        const at = (p: string) => ['fields', n, p];
        if (seen.has(f.key)) ctx.addIssue({ code: 'custom', path: at('key'), message: 'each key once' });
        if (f.type === 'enum' && !f.options)
          ctx.addIssue({ code: 'custom', path: at('options'), message: 'required' });
        if ((f.requirement === 'conditional') !== (f.condition !== undefined))
          ctx.addIssue({
            code: 'custom',
            path: at('condition'),
            message: 'with a conditional field only, then required',
          });
        if (f.condition && !seen.has(f.condition.field))
          ctx.addIssue({ code: 'custom', path: at('condition'), message: 'must name an earlier field' });
        const target = f.condition && i.fields.find((g) => g.key === f.condition?.field);
        const allowed = target?.type === 'yes_no_tbc' ? ['yes', 'no', 'tbc'] : target?.options;
        if (f.condition && allowed && !allowed.includes(f.condition.equals))
          ctx.addIssue({ code: 'custom', path: at('condition'), message: 'not an answer of that field' });
        seen.add(f.key);
      });
    }),
  describe: (i) =>
    `Create form template ${i.name} v${String(i.version)} with ${String(i.fields.length)} fields`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden(
        'forms.template.create (an AI agent proposes it with work.proposal.create; a person accepts)',
      );
    if (i.clientId) {
      // D-32 scope (review of #198): the client exists; a programme must be one of that client's.
      const scope = await scopeOf(ctx.tx, i.clientId, i.programmeId);
      if (!scope.client) throw new NotFound('client', i.clientId);
      if (!scope.programmeOfClient)
        throw new RuleViolation('D-32 scope', 'the programme is not one of this client');
    }
    if (await templateNamed(ctx.tx, i.name, i.version))
      throw new Conflict(`${i.name} v${String(i.version)} exists`);
    const row = {
      id: ctx.newId(),
      clientId: i.clientId ?? null,
      programmeId: i.programmeId ?? null,
      countryCode: i.countryCode ?? null,
      name: i.name,
      version: i.version,
      createdBy: ctx.actor.id,
      createdAt: ctx.now,
    };
    const fields = i.fields.map((f, n) => ({
      id: ctx.newId(),
      templateId: row.id,
      key: f.key,
      section: f.section,
      sortOrder: n + 1,
      labelEn: f.labelEn,
      labelZh: f.labelZh,
      type: f.type,
      requirement: f.requirement,
      answeredBy: f.answeredBy,
      options: f.options ?? null,
      condition: f.condition ?? null,
      guidanceEn: f.guidanceEn ?? null,
      guidanceZh: f.guidanceZh ?? null,
      dueOffset: f.dueOffset ?? null,
      createdAt: ctx.now,
    }));
    await insertTemplate(ctx.tx, row, fields);
    ctx.emit('forms.template.created', { templateId: row.id, version: row.version }, row.clientId);
    return {
      result: { id: row.id },
      audit: {
        objectType: 'form_template',
        objectId: row.id,
        clientId: row.clientId,
        before: null,
        after: { ...row, fields: fields.map((f) => f.key) },
      },
    };
  },
});
