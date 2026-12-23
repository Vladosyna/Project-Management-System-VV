// installers.terms.record — I1 (D-58): the terms agreed with an installer: credit limit, payment days, advance,
// cancellation and standby rules, with their source. New terms archive the ones before; nothing is edited or deleted.
import { z } from 'zod';
import { defineCommand, NotFound } from '../../kernel/index.ts';
import { installersPermissions } from '../permissions.ts';
import { activePartner, archiveTerms, insertTerms } from '../repository.ts';

const rule = z.string().trim().min(3).max(1000).optional();

export const recordTerms = defineCommand({
  name: 'installers.terms.record',
  permission: installersPermissions.recordTerms,
  input: z.object({
    partnerId: z.uuid(),
    currency: z.string().regex(/^[A-Z]{3}$/),
    creditLimit: z.number().min(0).max(100_000_000).multipleOf(0.01).optional(),
    paymentDays: z.number().int().min(0).max(365).optional(),
    advancePercent: z.number().min(0).max(100).multipleOf(0.01).optional(),
    cancellationRule: rule,
    standbyRule: rule,
    validFrom: z.iso.date(),
    /** The contract, quote or message the terms come from. */
    sourceRef: z.string().trim().min(3).max(300),
  }),
  describe: (i) => `Record the terms agreed with installer ${i.partnerId}, from ${i.validFrom}`,
  handle: async (ctx, i) => {
    if (!(await activePartner(ctx.tx, i.partnerId))) throw new NotFound('partner', i.partnerId);
    const before = await archiveTerms(ctx.tx, i.partnerId, ctx.now);
    const row = {
      id: ctx.newId(),
      partnerId: i.partnerId,
      currency: i.currency,
      creditLimit: i.creditLimit?.toFixed(2) ?? null,
      paymentDays: i.paymentDays ?? null,
      advancePercent: i.advancePercent?.toFixed(2) ?? null,
      cancellationRule: i.cancellationRule ?? null,
      standbyRule: i.standbyRule ?? null,
      validFrom: i.validFrom,
      sourceRef: i.sourceRef,
      recordedBy: ctx.actor.id,
      createdAt: ctx.now,
    };
    await insertTerms(ctx.tx, row);
    ctx.emit('installers.terms.recorded', { partnerId: i.partnerId }, null);
    return {
      result: { id: row.id },
      audit: {
        objectType: 'supplier_terms',
        objectId: row.id,
        clientId: null,
        before: before ?? null,
        after: row,
      },
    };
  },
});
