// org.site.setStatus — D-69 (3): a store is open, on hold or closed. On hold and closed need a reason and take the store
// out of the counts, alerts and schedule; its records, date and history stay, and opening it again brings it back.
import { z } from 'zod';
import { Conflict, defineCommand, NotFound } from '../../kernel/index.ts';
import { orgPermissions } from '../permissions.ts';
import { lockActiveSite, setSiteStatus as saveStatus } from '../repository.ts';

export const setSiteStatus = defineCommand({
  name: 'org.site.setStatus',
  permission: orgPermissions.setSiteStatus,
  input: z
    .object({
      siteId: z.uuid(),
      status: z.enum(['open', 'on_hold', 'closed']),
      /** Why it is on hold or closed. */
      reason: z.string().trim().min(1).max(500).optional(),
    })
    .refine((i) => i.status === 'open' || i.reason !== undefined, {
      path: ['reason'],
      message: 'give a reason',
    }),
  describe: (i) => `Set site ${i.siteId} to ${i.status}`,
  handle: async (ctx, i) => {
    const current = await lockActiveSite(ctx.tx, i.siteId);
    if (!current) throw new NotFound('site', i.siteId);
    const statusReason = i.status === 'open' ? null : (i.reason ?? null);
    if (current.status === i.status && current.statusReason === statusReason)
      throw new Conflict(`Site ${current.projectId} already has this status`);
    const today = ctx.now.toISOString().slice(0, 10);
    const after = {
      status: i.status,
      statusReason,
      // A corrected reason keeps the day it began.
      statusSince: i.status === current.status ? current.statusSince : today,
    };
    await saveStatus(ctx.tx, current.id, after);
    ctx.emit(
      'org.site.statusChanged',
      { siteId: current.id, projectId: current.projectId, from: current.status, to: i.status },
      current.clientId,
    );
    return {
      result: { projectId: current.projectId, ...after },
      audit: {
        objectType: 'site',
        objectId: current.id,
        clientId: current.clientId,
        before: {
          status: current.status,
          statusReason: current.statusReason,
          statusSince: current.statusSince,
        },
        after,
      },
    };
  },
});
