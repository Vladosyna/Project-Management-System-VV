// work.site.assignPm — Vlad (22 Dec): the Delivery Director names the project manager of a store; null leaves it
// without one (R26 then flags it). Only active staff who are not leaving (D-34 C8): the PM of a store also reads its
// restricted notes (migration 0010), so an unknown or archived account is refused.
import { z } from 'zod';
import { defineCommand, NotFound, RuleViolation } from '../../kernel/index.ts';
import { workPermissions } from '../permissions.ts';
import { activeStaffAmong, lockActiveLeaver, lockSitePm, setSitePm } from '../repository.ts';

/** Only active staff who are not leaving may be a store's PM or engineer. */
export async function assertMayBePm(
  tx: Parameters<typeof activeStaffAmong>[0],
  userId: string,
  place: 'project manager' | 'engineer' = 'project manager',
): Promise<void> {
  if (!(await activeStaffAmong(tx, [userId])).has(userId)) throw new NotFound('user', userId);
  if (await lockActiveLeaver(tx, userId))
    throw new RuleViolation('D-34 C8', `the ${place} must be someone who stays`);
}

export const assignPm = defineCommand({
  name: 'work.site.assignPm',
  permission: workPermissions.assignPm,
  input: z.object({ siteId: z.uuid(), pmId: z.uuid().nullable() }),
  describe: (i) => `Assign PM ${i.pmId ?? 'none'} to site ${i.siteId}`,
  handle: async (ctx, i) => {
    const current = await lockSitePm(ctx.tx, i.siteId);
    if (!current) throw new NotFound('site', i.siteId);
    if (i.pmId !== null) await assertMayBePm(ctx.tx, i.pmId);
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
