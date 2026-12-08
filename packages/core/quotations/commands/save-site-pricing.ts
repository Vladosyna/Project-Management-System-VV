// quotations.sitePricing.save — D-63 (Vlad, 8 Dec): a store's own pricing — hourly rate, hours and devices — planned, or
// as installed for projects billed after installation. Each field left out falls back to the client's settings and the
// store's installation plan. A reason is required; the previous version is archived, never deleted. An AI agent's call
// needs its source (D-58) and is recorded as done via AI.
import { z } from 'zod';
import { defineCommand, NotFound, ValidationFailed } from '../../kernel/index.ts';
import { quotationsPermissions } from '../permissions.ts';
import { archivePricing, insertPricing, lockActivePricing, sitesOf } from '../repository.ts';

export const saveSitePricing = defineCommand({
  name: 'quotations.sitePricing.save',
  permission: quotationsPermissions.saveSitePricing,
  input: z.object({
    siteId: z.uuid(),
    basis: z.enum(['planned', 'actual']),
    /** Net rate; grossed up by VAT under DDP like the client's rate (D-41). */
    hourlyRate: z
      .string()
      .regex(/^\d{1,10}(\.\d{1,2})?$/)
      .optional(),
    hours: z.number().min(0).max(100_000).multipleOf(0.5).optional(),
    devices: z
      .array(z.object({ model: z.string().trim().min(1).max(100), count: z.number().int().min(0).max(1000) }))
      .max(50)
      .optional(),
    reason: z.string().trim().min(1).max(500),
    sourceRef: z.string().trim().min(1).max(500).optional(),
  }),
  describe: (i) => `Set the ${i.basis} pricing of store ${i.siteId}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined && !i.sourceRef)
      throw new ValidationFailed([{ path: 'sourceRef', message: 'an AI agent names its source (D-58)' }]);
    const store = (await sitesOf(ctx.tx, [i.siteId]))[0];
    if (!store) throw new NotFound('site', i.siteId);
    const before = await lockActivePricing(ctx.tx, i.siteId);
    if (before) await archivePricing(ctx.tx, before.id, ctx.now);
    const row = {
      id: ctx.newId(),
      clientId: store.clientId,
      siteId: i.siteId,
      basis: i.basis,
      hourlyRate: i.hourlyRate ?? null,
      hours: i.hours === undefined ? null : String(i.hours),
      devices: i.devices ?? null,
      reason: i.reason,
      createdBy: ctx.actor.id,
      createdAt: ctx.now,
    };
    await insertPricing(ctx.tx, row);
    ctx.emit('quotations.sitePricing.saved', { siteId: i.siteId, basis: i.basis }, store.clientId);
    return {
      result: { id: row.id, replaced: before?.id ?? null },
      audit: {
        objectType: 'site_pricing',
        objectId: row.id,
        clientId: store.clientId,
        before: before ?? null,
        after: row,
      },
    };
  },
});
