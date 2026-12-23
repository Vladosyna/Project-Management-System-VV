// shipments.shipment.propose — E14 AC1 (D-34 N3): a shipment for one store or a batch, with carrier, AWB, declared
// value (the actual sales price), consignee and the devices by SN. AC2: every new shipment is a proposal — from a
// person or an AI agent — until a person confirms it. D-34 C8 / R33: never a departed staff member as consignee.
import { z } from 'zod';
import { defineCommand, NotFound, RuleViolation, ValidationFailed } from '../../kernel/index.ts';
import { shipmentsPermissions } from '../permissions.ts';
import { activeSites, insertShipment, isLeaver, SHIPMENT_PURPOSES } from '../repository.ts';

/** E14 AC1: the actual sales price of what is in the shipment. */
export const declaredValue = z.object({
  amount: z
    .string()
    .regex(/^\d{1,12}(\.\d{1,2})?$/, 'up to 12 digits and 2 decimals')
    .refine((a) => Number(a) > 0, 'above 0'),
  currency: z.string().regex(/^[A-Z]{3}$/, 'ISO 4217 code'),
});

export const proposeShipment = defineCommand({
  name: 'shipments.shipment.propose',
  permission: shipmentsPermissions.proposeShipment,
  input: z.object({
    carrier: z.string().trim().min(1).max(50),
    awb: z.string().trim().min(1).max(50),
    countryCode: z.string().regex(/^[A-Z]{2}$/, 'ISO 3166-1 alpha-2'),
    /** I11 (D-58): spares and replacements ship on their own; only "installation" counts in the stock check (R44). */
    purpose: z.enum(SHIPMENT_PURPOSES).optional(),
    /** AC1: the actual sales price; may come later, but is required to confirm. */
    declared: declaredValue.optional(),
    /** The person receiving it: a name at the market, or a staff member (then also consigneeUserId). */
    consignee: z.string().trim().min(1).max(200),
    consigneeUserId: z.uuid().optional(),
    eta: z.iso.date().optional(),
    items: z
      .array(
        z.object({
          siteId: z.uuid(),
          sn: z.string().trim().min(1).max(100).optional(),
          model: z.string().trim().min(1).max(100).optional(),
        }),
      )
      .min(1)
      .max(500),
    sourceRef: z.string().trim().min(1).max(500).optional(),
  }),
  describe: (i) => `Propose ${i.carrier} shipment ${i.awb}`,
  handle: async (ctx, i) => {
    // D-58 (audit pass → OCS proposals): an AI agent's proposal always names the message it came from.
    if (ctx.actor.via !== undefined && !i.sourceRef)
      throw new ValidationFailed([
        { path: 'sourceRef', message: 'required when an AI agent proposes (D-58)' },
      ]);
    if (i.consigneeUserId && (await isLeaver(ctx.tx, i.consigneeUserId)))
      throw new RuleViolation('D-34 C8 (R33)', 'the consignee has left Vionvision; name the successor');
    const siteIds = [...new Set(i.items.map((it) => it.siteId))];
    const sites = await activeSites(ctx.tx, siteIds);
    const missing = siteIds.find((id) => !sites.some((s) => s.id === id));
    if (missing) throw new NotFound('site', missing);
    const clientIds = new Set(sites.map((s) => s.clientId));
    if (clientIds.size > 1)
      throw new ValidationFailed([{ path: 'items', message: 'all stores of one client' }]);
    const clientId = sites[0]?.clientId ?? '';
    const row = {
      id: ctx.newId(),
      clientId,
      countryCode: i.countryCode,
      carrier: i.carrier,
      awb: i.awb,
      purpose: i.purpose ?? ('installation' as const),
      declaredAmount: i.declared?.amount ?? null,
      declaredCurrency: i.declared?.currency ?? null,
      consignee: i.consignee,
      status: 'planned' as const,
      eta: i.eta ?? null,
      sourceRef: i.sourceRef ?? null,
      proposedBy: ctx.actor.id,
      proposedVia: ctx.actor.via === undefined ? ('web' as const) : ('ai' as const),
      createdAt: ctx.now,
    };
    const items = i.items.map((it) => ({
      id: ctx.newId(),
      clientId,
      shipmentId: row.id,
      siteId: it.siteId,
      sn: it.sn ?? null,
      model: it.model ?? null,
      createdAt: ctx.now,
    }));
    await insertShipment(ctx.tx, row, items);
    ctx.emit('shipments.shipment.proposed', { shipmentId: row.id, sites: siteIds }, clientId);
    return {
      result: { id: row.id },
      audit: { objectType: 'shipment', objectId: row.id, clientId, before: null, after: { ...row, items } },
    };
  },
});
