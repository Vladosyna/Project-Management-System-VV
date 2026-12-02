// forms.siteForms.read — MI-2 (D-37): a store's forms for staff (the Market input tab). Its active requests with the
// template's name and version, status and due date; and the active templates that apply to the store (scope.ts) with no
// active request of the same name yet, newest version first, so a PM can open one. Queries run read-only.
import { z } from 'zod';
import { defineQuery, NotFound } from '../../kernel/index.ts';
import { formsPermissions } from '../permissions.ts';
import { activeRequestsOfSite, activeStore, activeTemplates } from '../repository.ts';
import { templateFits } from '../scope.ts';

export const siteForms = defineQuery({
  name: 'forms.siteForms.read',
  permission: formsPermissions.siteForms,
  input: z.object({ siteId: z.uuid() }),
  handle: async (ctx, i) => {
    const store = await activeStore(ctx.tx, i.siteId);
    if (!store) throw new NotFound('site', i.siteId);
    const requests = await activeRequestsOfSite(ctx.tx, store.id);
    const open = new Set(requests.map((r) => r.templateName));
    const templates = (await activeTemplates(ctx.tx))
      .filter((x) => templateFits(x, store) && !open.has(x.name))
      .filter((x, n, all) => all.findIndex((y) => y.name === x.name) === n) // newest version of each name
      .map((x) => ({ id: x.id, name: x.name, version: x.version }));
    return { requests, templates };
  },
});
