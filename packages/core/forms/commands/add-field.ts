// forms.field.add — D-72: a director or the sponsor adds a checklist item to a form for one store, the client's market
// or the whole client. The template stays as it is; the item shows only for its scope, also in requests already open.
// To take it away again, switch it off (forms.field.setUp): answers are never lost.
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound, RuleViolation } from '../../kernel/index.ts';
import { formsPermissions } from '../permissions.ts';
import { activeStore, fieldsOfTemplate, insertField, lockRequest } from '../repository.ts';
import { FieldScope, scopeColumns } from '../scope.ts';

const text = (max: number) => z.string().trim().min(1).max(max);

export const addField = defineCommand({
  name: 'forms.field.add',
  permission: formsPermissions.addField,
  input: z.object({
    siteId: z.uuid(),
    requestId: z.uuid(),
    appliesTo: FieldScope,
    labelEn: text(200),
    labelZh: text(200),
    guidanceEn: text(2000).optional(),
    guidanceZh: text(2000).optional(),
    requirement: z.enum(['required', 'optional']),
    /** Only for a form whose items are due before the installation (readiness); two working days before by default. */
    dueOffset: z.enum(['d_minus_20', 'd_minus_2', 'before_calibration']).optional(),
    reason: text(500),
  }),
  describe: (i) => `Add checklist item "${i.labelEn}" for the ${i.appliesTo} of site ${i.siteId}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined) throw new Forbidden('forms.field.add (a person, not an AI agent)');
    const request = await lockRequest(ctx.tx, i.requestId);
    const store = await activeStore(ctx.tx, i.siteId);
    if (!store || request?.siteId !== store.id) throw new NotFound('form_request', i.requestId);
    const items = (await fieldsOfTemplate(ctx.tx, request.templateId, store.id)).filter(
      (f) => f.type === 'checklist_item',
    );
    const last = items.at(-1);
    if (!last) throw new RuleViolation('D-72', 'this form has no checklist');
    if (items.some((f) => f.labelEn.toLowerCase() === i.labelEn.toLowerCase()))
      throw new Conflict('this checklist already has an item with this name');
    const id = ctx.newId();
    const row = {
      id,
      templateId: request.templateId,
      key: `x_${id.replaceAll('-', '')}`,
      section: last.section,
      sortOrder: last.sortOrder + 1,
      labelEn: i.labelEn,
      labelZh: i.labelZh,
      type: 'checklist_item' as const,
      requirement: i.requirement,
      answeredBy: 'market' as const,
      guidanceEn: i.guidanceEn ?? null,
      guidanceZh: i.guidanceZh ?? null,
      dueOffset: last.dueOffset === null ? null : (i.dueOffset ?? ('d_minus_2' as const)),
      createdAt: ctx.now,
      ...scopeColumns(i.appliesTo, store),
      clientId: store.clientId,
    };
    await insertField(ctx.tx, row);
    ctx.emit('forms.field.added', { field: row.key, siteId: row.siteId }, store.clientId);
    return {
      result: { id, field: row.key },
      audit: {
        objectType: 'form_field',
        objectId: id,
        clientId: store.clientId,
        before: null,
        after: { ...row, reason: i.reason, addedBy: ctx.actor.id },
      },
    };
  },
});
