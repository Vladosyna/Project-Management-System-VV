// forms.market.read — MI-5 (D-37 decision 1): the market's page. Every store of the link's client and country with its
// forms: the questions the market answers, their answers and what is missing. The database gives the scope (0058, 0060);
// no staff name, internal question or setting's reason is read here.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { firewallOfMarket } from '../../devices/index.ts';
import { marketFormOf } from '../market-form.ts';
import { filesOfRequest, filesUnder } from '../market-files.ts';
import { marketCommonFields } from '../market-link.config.ts';
import { formsPermissions } from '../permissions.ts';
import {
  commentsOf,
  marketRequests,
  marketSettings,
  marketSites,
  marketStoreProposals,
} from '../repository.ts';

export const marketForms = defineQuery({
  name: 'forms.market.read',
  permission: formsPermissions.marketForms,
  input: z.object({}),
  handle: async (ctx) => {
    const settings = await marketSettings(ctx.tx);
    const requests = await marketRequests(ctx.tx);
    const stores = [];
    for (const store of await marketSites(ctx.tx)) {
      const forms = [];
      for (const r of requests.filter((x) => x.siteId === store.id)) {
        const view = await marketFormOf(ctx.tx, r, settings);
        // Nothing in it is for the market (the installation day checklist): the market does not learn of it.
        if (view.fields.length === 0) continue;
        const files = await filesOfRequest(ctx.tx, r.id);
        const comments = await commentsOf(ctx.tx, r.id);
        forms.push({
          requestId: r.id,
          name: r.name,
          status: r.status,
          dueOn: r.dueOn,
          ...view,
          fields: view.fields.map(({ id, ...f }) => ({
            ...f,
            common: marketCommonFields.has(f.key),
            files: filesUnder(files, id),
            comments: comments
              .filter((c) => c.fieldId === id)
              .map((c) => ({ id: c.id, side: c.side, body: c.body, at: c.createdAt.toISOString() })),
          })),
        });
      }
      stores.push({ ...store, forms });
    }
    // An accepted one is in the list of stores already.
    const proposed = (await marketStoreProposals(ctx.tx)).filter((p) => p.status !== 'accepted');
    return { stores, proposed, firewall: await firewallOfMarket(ctx.tx) };
  },
});
