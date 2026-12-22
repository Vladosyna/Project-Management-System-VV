// forms.field.setUp — D-37 decision 4, D-70: a director or the sponsor switches a field or checklist item off or on, or
// makes it required or optional, for one store, the client's market or the whole client (D-72). These items feed the readiness and
// acceptance steps (SOP-DEL-04 §3 steps 6–8), so it takes a person and a reason. Answers and the template stay as they are.
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound, ValidationFailed } from '../../kernel/index.ts';
import { formsPermissions } from '../permissions.ts';
import {
  activeStore,
  archiveOverride,
  fieldsOfTemplate,
  insertOverride,
  lockRequest,
  overridesFor,
} from '../repository.ts';
import { FieldScope, scopeColumns } from '../scope.ts';

const SETTING = { off: 'disable', on: 'enable', required: 'change', optional: 'change' } as const;

export const setUpField = defineCommand({
  name: 'forms.field.setUp',
  permission: formsPermissions.setUpField,
  input: z.object({
    siteId: z.uuid(),
    requestId: z.uuid(),
    field: z.string().min(1).max(60),
    /** The item's English name, so that a person can read a proposal; refused when it is another item's. */
    item: z.string().trim().min(1).max(200).optional(),
    appliesTo: FieldScope,
    setting: z.enum(['off', 'on', 'required', 'optional']),
    reason: z.string().trim().min(1).max(500),
  }),
  describe: (i) => `Set ${i.field} to ${i.setting} for the ${i.appliesTo} of site ${i.siteId}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined) throw new Forbidden('forms.field.setUp (a person, not an AI agent)');
    const request = await lockRequest(ctx.tx, i.requestId);
    const store = await activeStore(ctx.tx, i.siteId);
    if (!store || request?.siteId !== store.id) throw new NotFound('form_request', i.requestId);
    const field = (await fieldsOfTemplate(ctx.tx, request.templateId, store.id)).find(
      (f) => f.key === i.field && f.archivedAt === null,
    );
    if (!field) throw new ValidationFailed([{ path: 'field', message: 'no such field' }]);
    if (i.item !== undefined && i.item !== field.labelEn)
      throw new ValidationFailed([{ path: 'item', message: 'not the name of this field' }]);
    const { siteId, countryCode } = scopeColumns(i.appliesTo, store);
    const action = SETTING[i.setting];
    const requirement = i.setting === 'required' || i.setting === 'optional' ? i.setting : null;
    const before = (await overridesFor(ctx.tx, store, [field.id])).find(
      (o) => o.siteId === siteId && o.countryCode === countryCode,
    );
    if (before?.action === action && before.requirement === requirement)
      throw new Conflict('this is already the setting');
    if (before) await archiveOverride(ctx.tx, before.id, ctx.now);
    const row = {
      id: ctx.newId(),
      clientId: store.clientId,
      countryCode,
      siteId,
      fieldId: field.id,
      action,
      requirement,
      reason: i.reason,
      createdBy: ctx.actor.id,
      createdAt: ctx.now,
    };
    await insertOverride(ctx.tx, row);
    ctx.emit('forms.field.setUp', { field: field.key, siteId, setting: i.setting }, store.clientId);
    return {
      result: { id: row.id },
      audit: {
        objectType: 'form_field_override',
        objectId: row.id,
        clientId: store.clientId,
        before: before ?? null,
        after: { ...row, field: field.key },
      },
    };
  },
});
