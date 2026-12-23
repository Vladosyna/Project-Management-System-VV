// installers.stock.read — D-59: per installer and catalogue code what is on hand and on its way, and the latest entries.
// Staff only: an installer's name and stock never reach a client (CLAUDE.md §3 rule 5).
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { CATALOGUE_CODES } from '../../quotations/index.ts';
import { installersPermissions } from '../permissions.ts';
import { recentStock, stockEntries } from '../repository.ts';
import { onHand } from '../rules/stock-balance.ts';

const RECENT = 100;

export const stock = defineQuery({
  name: 'installers.stock.read',
  permission: installersPermissions.stock,
  input: z.object({}),
  handle: async (ctx) => {
    const groups = new Map<string, Awaited<ReturnType<typeof stockEntries>>>();
    for (const e of await stockEntries(ctx.tx)) {
      const key = `${e.partnerId}:${e.itemCode}`;
      groups.set(key, [...(groups.get(key) ?? []), e]);
    }
    const balances = [...groups.values()].flatMap((entries) => {
      const [first] = entries;
      if (!first) return [];
      const { partnerId, partner, itemCode } = first;
      return [{ partnerId, partner, itemCode, ...onHand(entries) }];
    });
    return { items: CATALOGUE_CODES, balances, recent: await recentStock(ctx.tx, RECENT) };
  },
});
