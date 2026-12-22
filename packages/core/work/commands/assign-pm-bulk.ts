// work.site.assignPmBulk — Vlad (22 Dec): the Delivery Director names one project manager for many stores at once, the
// ones shown on the Projects page. Stores that already have a PM are skipped unless `replace` is set. All or nothing:
// one unknown store refuses the whole step. Same person check as work.site.assignPm.
import { z } from 'zod';
import { defineCommand, NotFound } from '../../kernel/index.ts';
import { workPermissions } from '../permissions.ts';
import { lockSitePms, setSitePms } from '../repository.ts';
import { assertMayBePm } from './assign-pm.ts';

export const assignPmBulk = defineCommand({
  name: 'work.site.assignPmBulk',
  permission: workPermissions.assignPmBulk,
  input: z.object({
    siteIds: z.array(z.uuid()).min(1).max(1000),
    pmId: z.uuid(),
    /** True: also change stores that already have another PM. */
    replace: z.boolean().default(false),
  }),
  describe: (i) => `Assign PM ${i.pmId} to ${String(i.siteIds.length)} sites`,
  handle: async (ctx, i) => {
    const ids = [...new Set(i.siteIds)];
    const sites = await lockSitePms(ctx.tx, ids);
    const missing = ids.find((id) => !sites.some((s) => s.id === id));
    if (missing) throw new NotFound('site', missing);
    await assertMayBePm(ctx.tx, i.pmId);
    const change = sites.filter((s) => s.pmId !== i.pmId && (i.replace || s.pmId === null));
    if (change.length > 0) {
      await setSitePms(
        ctx.tx,
        change.map((s) => s.id),
        i.pmId,
      );
    }
    for (const s of change) ctx.emit('work.site.pmAssigned', { siteId: s.id, pmId: i.pmId }, s.clientId);
    const clients = new Set(sites.map((s) => s.clientId));
    return {
      result: { assigned: change.length, skipped: sites.length - change.length },
      audit: {
        objectType: 'site_pm',
        objectId: i.pmId,
        clientId: clients.size === 1 ? (sites[0]?.clientId ?? null) : null,
        before: { sites: change.map((s) => ({ id: s.id, pmId: s.pmId })) },
        after: { pmId: i.pmId, sites: change.map((s) => s.id) },
      },
    };
  },
});
