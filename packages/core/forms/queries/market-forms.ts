// forms.market.read — MI-5 (D-37 decision 1): the market's page. Every store of the link's client and country with its
// forms: the questions the market answers, their answers and what is missing. The database gives the scope (0058, 0060);
// no staff name, internal question or setting's reason is read here.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { formView } from '../form-view.ts';
import { filesOfRequest, filesUnder } from '../market-files.ts';
import { marketCommonFields } from '../market-link.config.ts';
import { overrideOf, requirementOf } from '../overrides.ts';
import { formsPermissions } from '../permissions.ts';
import {
  currentAnswersOf,
  marketFields,
  marketRequests,
  marketSettings,
  marketSites,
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
        const fields = (await marketFields(ctx.tx, r.templateId, store.id)).flatMap((f) => {
          const requirement = requirementOf(f.requirement, overrideOf(f.id, store.id, settings));
          return requirement === null ? [] : [{ ...f, requirement: requirement as typeof f.requirement }];
        });
        const files = await filesOfRequest(ctx.tx, r.id);
        const view = formView(fields, await currentAnswersOf(ctx.tx, r.id));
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
          })),
        });
      }
      stores.push({ ...store, forms });
    }
    return { stores };
  },
});
