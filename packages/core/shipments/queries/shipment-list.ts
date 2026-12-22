// shipments.shipmentList.read — E14 (D-34 N3): the staff list of shipments — carrier, AWB, status, ETA, delivered day,
// customs issue, declared value, consignee, whether a person confirmed it, and the stores (Project IDs) and number of
// devices it serves. Open shipments (not delivered, returned or lost) first, newest first within each. Internal only.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { shipmentsPermissions } from '../permissions.ts';
import { allShipments, itemsOf } from '../repository.ts';

const DONE = new Set(['delivered', 'returned', 'lost']);

export const shipmentList = defineQuery({
  name: 'shipments.shipmentList.read',
  permission: shipmentsPermissions.shipmentList,
  input: z.object({}),
  handle: async (ctx) => {
    const rows = await allShipments(ctx.tx);
    const items = await itemsOf(
      ctx.tx,
      rows.map((r) => r.s.id),
    );
    const list = rows.map(({ s, clientCode }) => {
      const mine = items.filter((i) => i.shipmentId === s.id);
      return {
        id: s.id,
        clientCode,
        countryCode: s.countryCode,
        carrier: s.carrier,
        awb: s.awb,
        purpose: s.purpose,
        status: s.status,
        eta: s.eta,
        deliveredOn: s.deliveredOn,
        customsIssue: s.customsIssue,
        declared: s.declaredAmount ? { amount: s.declaredAmount, currency: s.declaredCurrency } : null,
        consignee: s.consignee,
        confirmed: s.confirmedAt !== null,
        proposedVia: s.proposedVia,
        stores: [...new Set(mine.map((i) => i.projectId))].sort(),
        devices: mine.filter((i) => i.sn !== null).length,
      };
    });
    return [...list.filter((r) => !DONE.has(r.status)), ...list.filter((r) => DONE.has(r.status))];
  },
});
