// E3, SOP-DEL-04 §1 and R8: use the lifecycle date and market agreement for active schedules.
import type { InstallationScheduleRow } from '@ocs/contracts';
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { lifecyclePermissions } from '../permissions.ts';
import { scheduleSites } from '../repository.ts';

export const installationSchedules = defineQuery({
  name: 'lifecycle.installationSchedules.read',
  permission: lifecyclePermissions.siteLifecycle,
  input: z.object({ siteId: z.uuid().optional() }),
  handle: async (ctx, { siteId }): Promise<InstallationScheduleRow[]> =>
    (await scheduleSites(ctx.tx, siteId)).map(({ planned, agreedOn, saved, ...site }) => {
      const date = planned ?? saved?.date ?? null;
      const status = planned ? (agreedOn ? 'confirmed' : 'tentative') : (saved?.status ?? 'unscheduled');
      const sameDate = saved?.date === date;
      return {
        ...site,
        date,
        status,
        revision: saved?.revision ?? null,
        localTime: sameDate ? saved.localTime : null,
        owner: saved?.owner ?? null,
        installer: saved?.installer ?? null,
        nextStep: saved?.nextStep ?? null,
        source: sameDate ? saved.source : null,
      };
    }),
});
