// commercial.warranty.set — D-107 (SOP-DEL-01 A5 "duration, start trigger"): how long the warranty runs and from which
// step, for a client in every country or in one; `months` null takes the terms away. The earlier terms are archived. A
// person sets them; an AI agent proposes them with their source.
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound } from '../../kernel/index.ts';
import { commercialPermissions } from '../permissions.ts';
import { archiveWarranty, findActiveClient, insertWarranty, warrantyOf } from '../repository.ts';

export const setWarranty = defineCommand({
  name: 'commercial.warranty.set',
  permission: commercialPermissions.setWarranty,
  input: z.object({
    clientId: z.uuid(),
    /** Null: the client in every country; a country with its own terms follows those. */
    countryCode: z
      .string()
      .regex(/^[A-Z]{2}$/)
      .nullable(),
    months: z.number().int().min(1).max(240).nullable(),
    /** What starts the warranty: the hardware delivered to the store, the installation or the acceptance. */
    startsAt: z.enum(['delivered', 'installed', 'accepted']),
    /** Where the terms are stated: contract and clause, quotation or e-mail; or why they are taken away. */
    reference: z.string().trim().min(1).max(300),
  }),
  describe: (i) =>
    `Warranty of client ${i.clientId} in ${i.countryCode ?? 'every country'}: ${i.months === null ? 'none recorded' : `${String(i.months)} months from ${i.startsAt}`}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden(
        'commercial.warranty.set (an AI agent proposes it with work.proposal.create; a person accepts)',
      );
    if (!(await findActiveClient(ctx.tx, i.clientId))) throw new NotFound('client', i.clientId);
    const old = await warrantyOf(ctx.tx, i.clientId, i.countryCode);
    const same = old?.months === i.months && old.startsAt === i.startsAt && old.reference === i.reference;
    if (same || (!old && i.months === null)) throw new Conflict('these warranty terms are already recorded');
    if (old) await archiveWarranty(ctx.tx, old.id, ctx.now);
    const id = i.months === null ? (old?.id ?? ctx.newId()) : ctx.newId();
    const terms = { countryCode: i.countryCode, startsAt: i.startsAt, reference: i.reference };
    if (i.months !== null) {
      const row = { id, clientId: i.clientId, ...terms, months: i.months, createdAt: ctx.now };
      if (!(await insertWarranty(ctx.tx, { ...row, setBy: ctx.actor.id })))
        throw new Conflict('someone else changed this; reload');
    }
    ctx.emit('commercial.warranty.set', { countryCode: i.countryCode, months: i.months }, i.clientId);
    return {
      result: { months: i.months },
      audit: {
        objectType: 'warranty_term',
        objectId: id,
        clientId: i.clientId,
        before: old ? { months: old.months, startsAt: old.startsAt, reference: old.reference } : null,
        after: { ...terms, months: i.months },
      },
    };
  },
});
