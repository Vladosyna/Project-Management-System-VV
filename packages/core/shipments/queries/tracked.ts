// shipments.tracked.read — E14 AC2: the shipments with this carrier still on their way, for the job that asks it for their
// status. "DHL Express" is DHL too. Proposals are included: the status helps the person who confirms. The system actor only.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { shipmentsPermissions } from '../permissions.ts';
import { openShipmentsOf } from '../repository.ts';

/** A number the carrier never closes is not asked for forever. */
const DAYS = 120;

export const tracked = defineQuery({
  name: 'shipments.tracked.read',
  permission: shipmentsPermissions.tracked,
  input: z.object({ carrier: z.string().trim().min(1).max(50) }),
  handle: async (ctx, i) =>
    (await openShipmentsOf(ctx.tx, i.carrier, new Date(ctx.now.getTime() - DAYS * 86_400_000))).map(
      (s) => s.awb,
    ),
});
