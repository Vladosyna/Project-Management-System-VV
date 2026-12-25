// work.site.assignEngineer — D-98 (Vlad, 25 Dec): the Delivery Director names the engineer of one store or many at once;
// null takes the engineer off. Stores that have another engineer are skipped unless `replace` is set. All or nothing: one
// unknown store refuses the whole step. Same person check as work.site.assignPm.
import { z } from 'zod';
import { defineCommand, NotFound } from '../../kernel/index.ts';
import { workPermissions } from '../permissions.ts';
import { lockSitePms, setSiteEngineer } from '../repository.ts';
import { assertMayBePm } from './assign-pm.ts';

export const assignEngineer = defineCommand({
  name: 'work.site.assignEngineer',
  permission: workPermissions.assignEngineer,
  input: z.object({
    siteIds: z.array(z.uuid()).min(1).max(1000),
    engineerId: z.uuid().nullable(),
    /** True: also change stores that already have another engineer. */
    replace: z.boolean().default(false),
  }),
  describe: (i) => `Assign engineer ${i.engineerId ?? 'none'} to ${String(i.siteIds.length)} sites`,
  handle: async (ctx, i) => {
    const ids = [...new Set(i.siteIds)];
    const sites = await lockSitePms(ctx.tx, ids);
    const missing = ids.find((id) => !sites.some((s) => s.id === id));
    if (missing) throw new NotFound('site', missing);
    if (i.engineerId !== null) await assertMayBePm(ctx.tx, i.engineerId, 'engineer');
    const change = sites.filter(
      (s) => s.engineerId !== i.engineerId && (i.replace || i.engineerId === null || s.engineerId === null),
    );
    const changed = change.map((s) => s.id);
    await setSiteEngineer(ctx.tx, changed, i.engineerId);
    for (const s of change)
      ctx.emit('work.site.engineerAssigned', { siteId: s.id, engineerId: i.engineerId }, s.clientId);
    const clients = new Set(sites.map((s) => s.clientId));
    return {
      result: { assigned: change.length, skipped: sites.length - change.length },
      audit: {
        objectType: 'site_engineer',
        objectId: i.engineerId ?? ids.join(',').slice(0, 36),
        clientId: clients.size === 1 ? (sites[0]?.clientId ?? null) : null,
        before: { sites: change.map((s) => ({ id: s.id, engineerId: s.engineerId })) },
        after: { engineerId: i.engineerId, sites: changed },
      },
    };
  },
});
