// devices.liveChanges.read — the change calendar (R22, Change-management SOP): changes to live devices by planned day, all of
// them or one store's, each with what still has to happen before or after it.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { devicesPermissions } from '../permissions.ts';
import { liveChangesOf } from '../repository.ts';

export const liveChanges = defineQuery({
  name: 'devices.liveChanges.read',
  permission: devicesPermissions.liveChanges,
  input: z.object({ siteId: z.uuid().optional() }),
  handle: async (ctx, i) =>
    (await liveChangesOf(ctx.tx, i.siteId)).map((c) => ({
      ...c,
      next: c.outcome
        ? ('none' as const)
        : c.executedOn
          ? ('confirm' as const)
          : c.noticeOn
            ? ('make' as const)
            : ('notice' as const),
    })),
});
