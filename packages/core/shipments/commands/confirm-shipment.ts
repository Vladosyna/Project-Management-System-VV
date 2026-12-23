// shipments.shipment.confirm — E14 AC2 (08-ai-and-mcp): a person confirms a proposed shipment; an AI agent or the
// system never does. AC1: the declared value (actual sales price) must be set by then. D-77: every device has its
// serial number (QR code) or device ID by then; spares may be parts without either. A device ID not linked yet or a missing
// MAC is named in the answer and does not hold it.
import { z } from 'zod';
import {
  Conflict,
  defineCommand,
  Forbidden,
  NotFound,
  RuleViolation,
  ValidationFailed,
} from '../../kernel/index.ts';
import { shipmentsPermissions } from '../permissions.ts';
import { readCodes } from '../packing.ts';
import { itemsOf, lockShipment, updateShipment } from '../repository.ts';

export const confirmShipment = defineCommand({
  name: 'shipments.shipment.confirm',
  permission: shipmentsPermissions.confirmShipment,
  input: z.object({ shipmentId: z.uuid() }),
  describe: (i) => `Confirm shipment ${i.shipmentId}`,
  handle: async (ctx, i) => {
    if (ctx.actor.kind !== 'staff' || ctx.actor.via !== undefined)
      throw new Forbidden('shipments.shipment.confirm (a person, not an AI agent)');
    const current = await lockShipment(ctx.tx, { id: i.shipmentId });
    if (!current) throw new NotFound('shipment', i.shipmentId);
    if (current.confirmedAt) throw new Conflict('this shipment is already confirmed');
    if (!current.declaredAmount)
      throw new ValidationFailed([{ path: 'declared', message: 'set the declared value first (E14 AC1)' }]);
    const items = await itemsOf(ctx.tx, [current.id]);
    if (current.purpose !== 'spares' && (items.length === 0 || items.some((x) => !x.sn && !x.deviceId)))
      throw new RuleViolation(
        'D-77',
        'every device of the shipment needs the serial number scanned from it, or its device ID',
      );
    const devices = await readCodes(
      ctx.tx,
      items.flatMap((x) => (x.sn ? [x.sn] : [])),
    );
    const set = { confirmedBy: ctx.actor.id, confirmedAt: ctx.now };
    await updateShipment(ctx.tx, current.id, set);
    ctx.emit('shipments.shipment.confirmed', { shipmentId: current.id }, current.clientId);
    return {
      result: {
        id: current.id,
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
