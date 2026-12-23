// shipments.codes.check — D-77: what the scanned or typed codes are, before anything is saved: the CPU number, and by
// the factory list the serial number, model and MAC. Internal only.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { readCodes } from '../packing.ts';
import { shipmentsPermissions } from '../permissions.ts';

export const checkCodes = defineQuery({
  name: 'shipments.codes.check',
  permission: shipmentsPermissions.checkCodes,
  input: z.object({ codes: z.array(z.string().trim().min(1).max(500)).min(1).max(500) }),
  handle: async (ctx, i) => readCodes(ctx.tx, i.codes),
});
