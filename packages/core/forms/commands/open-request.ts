// forms.request.open — MI-1 (D-37 §1): a PM or director opens a store's Market Input request on a template version that
// applies to the store: a base template, or one of the store's client (and, if set, its programme and country). One
// active request per store and template name, whatever the version (moving a store to a new version is a later
// action); it starts as not started, with an optional due date.
import { z } from 'zod';
import { Conflict, defineCommand, NotFound, RuleViolation } from '../../kernel/index.ts';
import { formsPermissions } from '../permissions.ts';
import { activeRequest, activeStore, activeTemplate, insertRequest } from '../repository.ts';

export const openRequest = defineCommand({
  name: 'forms.request.open',
  permission: formsPermissions.openRequest,
  input: z.object({ siteId: z.uuid(), templateId: z.uuid(), dueOn: z.iso.date().optional() }),
  describe: (i) => `Open a Market Input request for store ${i.siteId}`,
  handle: async (ctx, i) => {
    const store = await activeStore(ctx.tx, i.siteId);
    if (!store) throw new NotFound('site', i.siteId);
    const template = await activeTemplate(ctx.tx, i.templateId);
    if (!template) throw new NotFound('form_template', i.templateId);
    const fits =
      template.clientId === null ||
      (template.clientId === store.clientId &&
        (template.programmeId === null || template.programmeId === store.programmeId) &&
        (template.countryCode === null || template.countryCode === store.countryCode));
    if (!fits) throw new RuleViolation('D-37 §1', 'the template is for another client, programme or country');
    if (await activeRequest(ctx.tx, store.id, template.name))
      throw new Conflict('this store already has an active request on this form (any version)');
    const row = {
      id: ctx.newId(),
      clientId: store.clientId,
      siteId: store.id,
      templateId: template.id,
      dueOn: i.dueOn ?? null,
      status: 'not_started' as const,
      createdBy: ctx.actor.id,
      createdAt: ctx.now,
    };
    if (!(await insertRequest(ctx.tx, row))) throw new Conflict('someone else opened this request; reload');
    ctx.emit('forms.request.opened', { requestId: row.id, siteId: store.id }, store.clientId);
    return {
      result: { id: row.id },
      audit: {
        objectType: 'form_request',
        objectId: row.id,
        clientId: store.clientId,
        before: null,
        after: row,
      },
    };
  },
});
