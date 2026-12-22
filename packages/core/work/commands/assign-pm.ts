// work.site.assignPm — Vlad (22 Dec): the Delivery Director names the project manager of a store; null leaves it
// without one (R26 then flags it). Only active staff who are not leaving (D-34 C8): the PM of a store also reads its
// restricted notes (migration 0010), so an unknown or archived account is refused.
import { z } from 'zod';
import { defineCommand, NotFound, RuleViolation } from '../../kernel/index.ts';
import { workPermissions } from '../permissions.ts';
import { activeStaffAmong, lockActiveLeaver, lockSitePm, setSitePm } from '../repository.ts';

export const assignPm = defineCommand({
  name: 'work.site.assignPm',
  permission: workPermissions.assignPm,
  input: z.object({ siteId: z.uuid(), pmId: z.uuid().nullable() }),
  describe: (i) => `Assign PM ${i.pmId ?? 'none'} to site ${i.siteId}`,
  handle: async (ctx, i) => {
    const current = await lockSitePm(ctx.tx, i.siteId);
    if (!current) throw new NotFound('site', i.siteId);
    if (i.pmId !== null) {
      if (!(await activeStaffAmong(ctx.tx, [i.pmId])).has(i.pmId)) throw new NotFound('user', i.pmId);
      if (await lockActiveLeaver(ctx.tx, i.pmId))
        throw new RuleViolation('D-34 C8', 'the project manager must be someone who stays');
    }
    await setSitePm(ctx.tx, current.id, i.pmId);
    ctx.emit('work.site.pmAssigned', { siteId: current.id, pmId: i.pmId }, current.clientId);
    return {
      result: { pmId: i.pmId },
      audit: {
        objectType: 'site',
        objectId: current.id,
        clientId: current.clientId,
        before: { pmId: current.pmId },
        after: { pmId: i.pmId },
      },
    };
  },
});
