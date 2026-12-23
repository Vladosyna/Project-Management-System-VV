// shipments.shipment.confirm — E14 AC2 (08-ai-and-mcp): a person confirms a proposed shipment; an AI agent or the
// system never does. AC1: the declared value (actual sales price) must be set by then. It may be given
// with the confirmation. D-80: devices without a serial number or device ID do not hold it: their codes may follow later. How
// many are missing, a device ID not linked yet and a missing MAC are named in the answer.
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound, ValidationFailed } from '../../kernel/index.ts';
import { declaredValue } from './propose-shipment.ts';
import { shipmentsPermissions } from '../permissions.ts';
import { readCodes } from '../packing.ts';
import { itemsOf, lockShipment, updateShipment } from '../repository.ts';

export const confirmShipment = defineCommand({
  name: 'shipments.shipment.confirm',
  permission: shipmentsPermissions.confirmShipment,
  input: z.object({
    shipmentId: z.uuid(),
    /** When the proposal came without it. */
    declared: declaredValue.optional(),
  }),
  describe: (i) => `Confirm shipment ${i.shipmentId}`,
  handle: async (ctx, i) => {
    if (ctx.actor.kind !== 'staff' || ctx.actor.via !== undefined)
      throw new Forbidden('shipments.shipment.confirm (a person, not an AI agent)');
    const current = await lockShipment(ctx.tx, { id: i.shipmentId });
    if (!current) throw new NotFound('shipment', i.shipmentId);
    if (current.confirmedAt) throw new Conflict('this shipment is already confirmed');
    if (current.declaredAmount && i.declared) throw new Conflict('the declared value is set already');
    if (!current.declaredAmount && !i.declared)
      throw new ValidationFailed([{ path: 'declared', message: 'set the declared value first (E14 AC1)' }]);
    const items = await itemsOf(ctx.tx, [current.id]);
    const devices = await readCodes(
      ctx.tx,
      items.flatMap((x) => (x.sn ? [x.sn] : [])),
    );
    const set = {
      confirmedBy: ctx.actor.id,
      confirmedAt: ctx.now,
      ...(i.declared ? { declaredAmount: i.declared.amount, declaredCurrency: i.declared.currency } : {}),
    };
    await updateShipment(ctx.tx, current.id, set);
    ctx.emit('shipments.shipment.confirmed', { shipmentId: current.id }, current.clientId);
    return {
      result: {
        id: current.id,
        withoutCode: items.filter((x) => !x.sn && !x.deviceId).length,
        notLinked: items.filter((x) => !x.sn !== !x.deviceId).map((x) => x.sn ?? x.deviceId),
        withoutMac: devices.flatMap((d) => (d.sn && !d.mac ? [d.sn] : [])),
      },
      audit: {
        objectType: 'shipment',
        objectId: current.id,
        clientId: current.clientId,
        before: { confirmedAt: null },
        after: set,
      },
    };
  },
});
