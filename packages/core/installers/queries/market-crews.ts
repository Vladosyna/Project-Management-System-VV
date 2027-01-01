// installers.marketCrews.read — PC AC2, D-50: who comes to the stores of a market, for the visits it has to let in. The
// database gives the scope (app.market_crews, 0098): confirmed people only, never the installer company.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { installersPermissions } from '../permissions.ts';
import { crewsOfMarket } from '../repository.ts';

export const marketCrews = defineQuery({
  name: 'installers.marketCrews.read',
  permission: installersPermissions.marketCrews,
  input: z.object({}),
  handle: async (ctx) => ({ visits: await crewsOfMarket(ctx.tx) }),
});
