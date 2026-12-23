// shipments.shipment.setDevices — D-77: what one store gets in a shipment that is not confirmed yet, from the codes scanned on
// the boxes or typed in. A code the factory list knows becomes its serial number and model; an unknown one is refused by
// name, unless the person says it is the serial number itself. The list replaces the store's earlier one, which is archived.
import { z } from 'zod';
import { Conflict, defineCommand, NotFound, ValidationFailed } from '../../kernel/index.ts';
import { readCodes } from '../packing.ts';
import { shipmentsPermissions } from '../permissions.ts';
import { activeSites, archiveItemsOfSite, insertItems, lockShipment, shippedDevices } from '../repository.ts';

export const setShipmentDevices = defineCommand({
  name: 'shipments.shipment.setDevices',
  permission: shipmentsPermissions.setShipmentDevices,
  input: z.object({
    shipmentId: z.uuid(),
    siteId: z.uuid(),
    codes: z.array(z.string().trim().min(1).max(500)).min(1).max(500),
    /** Codes the factory list does not know and the person confirms as serial numbers. */
    unknownAreSerials: z.boolean().optional(),
  }),
  describe: (i) => `Set ${String(i.codes.length)} device(s) of shipment ${i.shipmentId}`,
  handle: async (ctx, i) => {
    const current = await lockShipment(ctx.tx, { id: i.shipmentId });
    if (!current) throw new NotFound('shipment', i.shipmentId);
    if (current.confirmedAt) throw new Conflict('this shipment is already confirmed');
    const store = (await activeSites(ctx.tx, [i.siteId]))[0];
    if (store?.clientId !== current.clientId) throw new NotFound('site of this client', i.siteId);
    const read = await readCodes(ctx.tx, i.codes);
    const unknown = read.filter((r) => !r.known).map((r) => r.sn);
    if (unknown.length > 0 && !i.unknownAreSerials)
      throw new ValidationFailed([
        { path: 'codes', message: `not in the factory list: ${unknown.join(', ')}` },
      ]);
    const label = unknown.find((c) => !/^[\w-]{4,100}$/.test(c));
    if (label)
      throw new ValidationFailed([{ path: 'codes', message: `not a serial number: ${label.slice(0, 100)}` }]);
    // One serial number is in one shipment (0034): said by name instead of a database error.
    const taken = (
      await shippedDevices(
        ctx.tx,
        read.map((r) => r.sn.toUpperCase()),
      )
    ).filter((x) => x.shipmentId !== current.id || x.siteId !== i.siteId);
    if (taken.length > 0)
      throw new ValidationFailed([
        {
          path: 'codes',
          message: `already in a shipment: ${taken.map((x) => `${x.sn ?? ''} (${x.awb}, ${x.projectId})`).join(', ')}`,
        },
      ]);
    const rows = read.map((r) => ({
      id: ctx.newId(),
      clientId: current.clientId,
      shipmentId: current.id,
      siteId: i.siteId,
      sn: r.sn,
      model: r.model,
      createdAt: ctx.now,
    }));
    const before = await archiveItemsOfSite(ctx.tx, current.id, i.siteId, ctx.now);
    await insertItems(ctx.tx, rows);
    ctx.emit(
      'shipments.shipment.devicesSet',
      { shipmentId: current.id, siteId: i.siteId, devices: rows.length },
      current.clientId,
    );
    return {
      result: { devices: rows.length, withoutMac: read.filter((r) => !r.mac).map((r) => r.sn) },
      audit: {
        objectType: 'shipment',
        objectId: current.id,
        clientId: current.clientId,
        before: { siteId: i.siteId, sns: before },
        after: { siteId: i.siteId, sns: rows.map((r) => r.sn), notInList: unknown },
      },
    };
  },
});
