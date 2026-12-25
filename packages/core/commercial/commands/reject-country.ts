// commercial.country.reject — D-45, 08-ai-and-mcp: a person refuses a country DPIA or LPA an AI agent proposed, with a
// reason. It is archived, never deleted, and the record it had replaced is in force again.
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound } from '../../kernel/index.ts';
import { commercialPermissions } from '../permissions.ts';
import { lockActiveCountry, replacedCountry, updateCountry } from '../repository.ts';

export const rejectCountry = defineCommand({
  name: 'commercial.country.reject',
  permission: commercialPermissions.rejectCountry,
  input: z.object({ recordId: z.uuid(), reason: z.string().trim().min(1).max(500) }),
  describe: (i) => `Reject country DPIA / LPA ${i.recordId}: ${i.reason}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden('commercial.country.reject (a person, not an AI agent)');
    const current = await lockActiveCountry(ctx.tx, { id: i.recordId });
    if (!current) throw new NotFound('country_compliance', i.recordId);
    if (current.confirmedAt) throw new Conflict('this record is confirmed; record the new status instead');
    await updateCountry(ctx.tx, current.id, { archivedAt: ctx.now });
    const before = await replacedCountry(ctx.tx, current);
    if (before) await updateCountry(ctx.tx, before, { archivedAt: null });
    ctx.emit('commercial.country.rejected', { recordId: current.id }, current.clientId);
    return {
      result: { id: current.id, restored: before ?? null },
      audit: {
        objectType: 'country_compliance',
        objectId: current.id,
        clientId: current.clientId,
        before: current,
        after: { archivedAt: ctx.now, reason: i.reason, decision: 'rejected', restored: before ?? null },
      },
    };
  },
});
