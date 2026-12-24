// work.site.setExtraPm — D-89 (Vlad, 24 Dec): the Delivery Director adds a project manager beside the main one, or takes
// them off, for one store or many at once. The main PM still answers for the store; the added one sees it as their own,
// gets the same reminders and reads its restricted notes. The main PM of a store is skipped. All or nothing: one unknown
// store refuses the whole step. Same person check as work.site.assignPm.
import { z } from 'zod';
import { defineCommand, NotFound } from '../../kernel/index.ts';
import { workPermissions } from '../permissions.ts';
import { lockSitePms, setExtraPm as store } from '../repository.ts';
import { assertMayBePm } from './assign-pm.ts';

export const setExtraPm = defineCommand({
  name: 'work.site.setExtraPm',
  permission: workPermissions.setExtraPm,
  input: z.object({
    siteIds: z.array(z.uuid()).min(1).max(1000),
    userId: z.uuid(),
    /** False: take the person off these stores. */
    on: z.boolean(),
  }),
  describe: (i) =>
    `${i.on ? 'Add' : 'Take off'} PM ${i.userId} beside the main one: ${String(i.siteIds.length)} sites`,
  handle: async (ctx, i) => {
    const ids = [...new Set(i.siteIds)];
    const sites = await lockSitePms(ctx.tx, ids);
    const missing = ids.find((id) => !sites.some((s) => s.id === id));
    if (missing) throw new NotFound('site', missing);
    if (i.on) await assertMayBePm(ctx.tx, i.userId);
    const change = sites.filter((s) => s.pmId !== i.userId && s.extraPmIds.includes(i.userId) !== i.on);
    const changed = change.map((s) => s.id);
    await store(ctx.tx, changed, i.userId, i.on);
    for (const s of change)
      ctx.emit('work.site.extraPmSet', { siteId: s.id, userId: i.userId, on: i.on }, s.clientId);
    const clients = new Set(sites.map((s) => s.clientId));
    return {
      result: { changed: changed.length, skipped: sites.length - changed.length },
      audit: {
        objectType: 'site_pm',
        objectId: i.userId,
        clientId: clients.size === 1 ? (sites[0]?.clientId ?? null) : null,
        before: { extraPm: !i.on, sites: changed },
        after: { extraPm: i.on, sites: changed },
      },
    };
  },
});
