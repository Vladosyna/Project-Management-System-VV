// intake.handoverNeeded.read — D-71: whether the project's market uses the handover, and if not, why and since when.
import { z } from 'zod';
import { defineQuery, NotFound } from '../../kernel/index.ts';
import { intakePermissions } from '../permissions.ts';
import { handoverOffAt } from '../repository.ts';

export const handoverNeeded = defineQuery({
  name: 'intake.handoverNeeded.read',
  permission: intakePermissions.handoverNeeded,
  input: z.object({ siteId: z.uuid() }),
  handle: async (ctx, i) => {
    const market = await handoverOffAt(ctx.tx, i.siteId);
    if (!market) throw new NotFound('site', i.siteId);
    const { clientId, countryCode, off } = market;
    return {
      clientId,
      countryCode,
      off: off
        ? {
            reason: off.reason,
            since: off.createdAt.toISOString().slice(0, 10),
            /** D-105: off for the client in every country, not for this market only. */
            wholeClient: off.countryCode === null,
          }
        : null,
    };
  },
});
