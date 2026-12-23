// shipments.shipment.setDevices — D-77: what one store gets in a shipment, from the QR codes
// scanned or typed in. The code is the serial number; the factory list gives the device ID and model. A code nobody knows yet
// is saved all the same and gets its device ID with the next list. The list replaces the store's earlier one (archived).
// A store that is not in the shipment yet joins it with its codes; an empty list takes the store out, never the last one.
// D-80: codes may follow after the confirmation, for the stores in the shipment; the stores themselves then stay as they are.
import { z } from 'zod';
import { Conflict, defineCommand, NotFound, RuleViolation, ValidationFailed } from '../../kernel/index.ts';
import { readCodes } from '../packing.ts';
import { shipmentsPermissions } from '../permissions.ts';
import {
  activeSites,
  archiveItemsOfSite,
  insertItems,
  itemsOf,
  lockShipment,
  shippedDevices,
} from '../repository.ts';

export const setShipmentDevices = defineCommand({
  name: 'shipments.shipment.setDevices',
  permission: shipmentsPermissions.setShipmentDevices,
  input: z.object({
    shipmentId: z.uuid(),
    siteId: z.uuid(),
    codes: z.array(z.string().trim().min(1).max(500)).max(500),
  }),
  describe: (i) => `Set ${String(i.codes.length)} device(s) of shipment ${i.shipmentId}`,
  handle: async (ctx, i) => {
    const current = await lockShipment(ctx.tx, { id: i.shipmentId });
    if (!current) throw new NotFound('shipment', i.shipmentId);
    const store = (await activeSites(ctx.tx, [i.siteId]))[0];
    if (store?.clientId !== current.clientId) throw new NotFound('site of this client', i.siteId);
    const stores = new Set((await itemsOf(ctx.tx, [current.id])).map((x) => x.siteId));
    if (current.confirmedAt && (i.codes.length === 0 || !stores.has(i.siteId)))
      throw new Conflict('this shipment is confirmed: its stores stay, only their codes can be added');
    if (i.codes.length === 0) {
      if (!stores.has(i.siteId)) throw new NotFound('store of this shipment', i.siteId);
      if (stores.size === 1)
        throw new RuleViolation('E14 AC1', 'a shipment serves at least one store; name another one first');
    }
    const read = await readCodes(ctx.tx, i.codes);
    // One device is in one shipment (0034, 0075): said by name instead of a database error.
    const taken = (
      await shippedDevices(
        ctx.tx,
        read.flatMap((r) => [r.sn, r.deviceId].flatMap((c) => (c ? [c.toUpperCase()] : []))),
      )
    ).filter((x) => x.shipmentId !== current.id || x.siteId !== i.siteId);
    if (taken.length > 0)
      throw new ValidationFailed([
        {
          path: 'codes',
          message: `already in a shipment: ${taken.map((x) => `${x.sn ?? x.deviceId ?? ''} (${x.awb}, ${x.projectId})`).join(', ')}`,
        },
      ]);
    const rows = read.map((r) => ({
      id: ctx.newId(),
      clientId: current.clientId,
      shipmentId: current.id,
      siteId: i.siteId,
      sn: r.sn,
      deviceId: r.deviceId,
      model: r.model,
      createdAt: ctx.now,
    }));
    const before = await archiveItemsOfSite(ctx.tx, current.id, i.siteId, ctx.now);
    if (rows.length > 0) await insertItems(ctx.tx, rows);
    ctx.emit(
      'shipments.shipment.devicesSet',
      { shipmentId: current.id, siteId: i.siteId, devices: rows.length },
      current.clientId,
    );
    return {
      result: { devices: rows.length, notLinked: read.filter((r) => !r.deviceId || !r.sn).length },
      audit: {
        objectType: 'shipment',
        objectId: current.id,
        clientId: current.clientId,
        before: { siteId: i.siteId, devices: before },
        after: { siteId: i.siteId, devices: rows.map((r) => ({ deviceId: r.deviceId, sn: r.sn })) },
      },
    };
  },
});
