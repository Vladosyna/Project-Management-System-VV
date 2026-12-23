// shipments.shipmentList.read — E14 (D-34 N3): the staff list of shipments — carrier, AWB, status, ETA, delivered day,
// customs issue, declared value, consignee, whether a person confirmed it, and the stores (Project IDs) and number of
// devices it serves. Open shipments (not delivered, returned or lost) first, newest first within each. Internal only.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { shipmentsPermissions } from '../permissions.ts';
import { readCodes } from '../packing.ts';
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
    const open = new Set(rows.filter((r) => !DONE.has(r.s.status)).map((r) => r.s.id));
    const sns = items.flatMap((i) => (i.sn && open.has(i.shipmentId) ? [i.sn] : []));
    const withMac = new Set(
      (await readCodes(ctx.tx, sns)).flatMap((d) => (d.mac && d.sn ? [d.sn.toUpperCase()] : [])),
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
        stores: [...new Set(mine.flatMap((i) => (i.projectId ? [i.projectId] : [])))].sort(),
        devices: mine.filter((i) => i.sn ?? i.deviceId).length,
        /** D-77: what each store gets, by serial number or device ID; and what is still unknown. */
        packing: [
          ...new Map(mine.flatMap((i) => (i.siteId ? [[i.siteId, i.projectId ?? ''] as const] : []))),
        ].map(([siteId, projectId]) => ({
          siteId,
          projectId,
          codes: mine.flatMap((i) => {
            const code = i.sn ?? i.deviceId;
            return i.siteId === siteId && code ? [code] : [];
          }),
        })),
        withoutCode: mine.filter((i) => !i.sn && !i.deviceId).length,
        notLinked: mine.filter((i) => !i.sn !== !i.deviceId).length,
        withoutMac: open.has(s.id)
          ? mine.filter((i) => i.sn !== null && !withMac.has(i.sn.toUpperCase())).length
          : 0,
      };
    });
    return [...list.filter((r) => !DONE.has(r.status)), ...list.filter((r) => DONE.has(r.status))];
  },
});
