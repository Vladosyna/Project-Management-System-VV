// forms.storeProposals.read — MI-5 (D-37 decision 1): the stores markets proposed that wait for a person's decision, each with the
// forms the other stores of that market have open, to open with it.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { formsPermissions } from '../permissions.ts';
import { formsOfMarket, openStoreProposals } from '../repository.ts';
import { templateFits } from '../scope.ts';

export const storeProposals = defineQuery({
  name: 'forms.storeProposals.read',
  permission: formsPermissions.storeProposals,
  input: z.object({}),
  handle: async (ctx) => {
    const markets = new Map<string, { templateId: string; name: string }[]>();
    const out = [];
    for (const p of await openStoreProposals(ctx.tx)) {
      const key = `${p.clientId} ${p.countryCode}`;
      let forms = markets.get(key);
      if (!forms) {
        // A new store has no programme yet, so a form of one programme is not offered.
        forms = (await formsOfMarket(ctx.tx, p.clientId, p.countryCode))
          .filter((f) => templateFits(f, { ...p, programmeId: null }))
          .map((f) => ({ templateId: f.id, name: f.name }));
        markets.set(key, forms);
      }
      out.push({ ...p, forms });
    }
    return out;
  },
});
