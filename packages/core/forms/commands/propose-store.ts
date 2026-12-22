// forms.marketStore.propose — MI-5 (D-37 decision 1, market-input-in-ocs.md §1): the market proposes a store that is
// missing from its list. The client and country come from the link, never from the caller. Nothing is created: a person
// at Vionvision decides.
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, RuleViolation } from '../../kernel/index.ts';
import { marketLinkPolicy } from '../market-link.config.ts';
import { formsPermissions } from '../permissions.ts';
import { insertStoreProposal, marketScope, marketSites, marketStoreProposals } from '../repository.ts';
import { sameStore } from '../same-store.ts';

export const proposeStore = defineCommand({
  name: 'forms.marketStore.propose',
  permission: formsPermissions.proposeStore,
  input: z.object({
    name: z.string().trim().min(1).max(200),
    cityName: z.string().trim().min(1).max(100),
    address: z.string().trim().min(1).max(300).optional(),
    openingOn: z.iso.date().optional(),
    note: z.string().trim().min(1).max(1000).optional(),
  }),
  describe: (i) => `Market proposes store ${i.name} in ${i.cityName}`,
  handle: async (ctx, i) => {
    const scope = await marketScope(ctx.tx);
    if (!scope) throw new Forbidden('forms.marketStore.propose');
    const open = (await marketStoreProposals(ctx.tx)).filter((p) => p.status === 'open');
    const store = { name: i.name, city: i.cityName };
    if ([...(await marketSites(ctx.tx)), ...open].some((s) => sameStore(s, store)))
      throw new Conflict('this store is in the list or proposed already');
    if (open.length >= marketLinkPolicy.openStoreProposals)
      throw new RuleViolation(
        'MI-5',
        `at most ${String(marketLinkPolicy.openStoreProposals)} stores wait for a decision`,
      );
    const row = {
      id: ctx.newId(),
      clientId: scope.clientId,
      countryCode: scope.countryCode,
      name: i.name,
      cityName: i.cityName,
      address: i.address ?? null,
      openingOn: i.openingOn ?? null,
      note: i.note ?? null,
      proposedBy: ctx.actor.id,
      createdAt: ctx.now,
    };
    await insertStoreProposal(ctx.tx, row);
    ctx.emit('forms.marketStore.proposed', { proposalId: row.id }, row.clientId);
    return {
      result: { id: row.id },
      audit: {
        objectType: 'market_store_proposal',
        objectId: row.id,
        clientId: row.clientId,
        before: null,
        after: row,
      },
    };
  },
});
