// forms.request.open — MI-1 (D-37 §1): a PM or director opens a store's Market Input request on a template version that
// applies to the store: a base template, or one of the store's client (and, if set, its programme and country). One
// active request per store and template name, whatever the version (moving a store to a new version is a later
// action); it starts as not started, with an optional due date.
import { z } from 'zod';
import { defineCommand } from '../../kernel/index.ts';
import { openForm } from '../open-form.ts';
import { formsPermissions } from '../permissions.ts';

export const openRequest = defineCommand({
  name: 'forms.request.open',
  permission: formsPermissions.openRequest,
  input: z.object({ siteId: z.uuid(), templateId: z.uuid(), dueOn: z.iso.date().optional() }),
  describe: (i) => `Open a Market Input request for store ${i.siteId}`,
  handle: async (ctx, i) => {
    const row = await openForm(ctx, i);
    return {
      result: { id: row.id },
      audit: {
        objectType: 'form_request',
        objectId: row.id,
        clientId: row.clientId,
        before: null,
        after: row,
      },
    };
  },
});
