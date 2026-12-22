// commercial.poException.read — I3 (D-58): the store's letter of commitment, if any: where it is, until when, and whether
// the sponsor accepted it. Staff only.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { commercialPermissions } from '../permissions.ts';
import { poExceptionOf } from '../repository.ts';

export const poExceptionQuery = defineQuery({
  name: 'commercial.poException.read',
  permission: commercialPermissions.readPoException,
  input: z.object({ siteId: z.uuid() }),
  handle: async (ctx, i) => {
    const row = await poExceptionOf(ctx.tx, i.siteId);
    return row ? { ...row, approvedAt: row.approvedAt?.toISOString() ?? null } : null;
  },
});
