// shipments.shipment.reject — E14 AC2: a person refuses a proposed shipment, with a reason. The shipment and its devices are
// archived, never deleted: the devices and the AWB are free for the right shipment.
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound } from '../../kernel/index.ts';
import { shipmentsPermissions } from '../permissions.ts';
import { archiveItems, itemsOf, lockShipment, updateShipment } from '../repository.ts';

export const rejectShipment = defineCommand({
  name: 'shipments.shipment.reject',
  permission: shipmentsPermissions.rejectShipment,
  input: z.object({ shipmentId: z.uuid(), reason: z.string().trim().min(1).max(500) }),
  describe: (i) => `Reject shipment ${i.shipmentId}: ${i.reason}`,
  handle: async (ctx, i) => {
    if (ctx.actor.kind !== 'staff' || ctx.actor.via !== undefined)
      throw new Forbidden('shipments.shipment.reject (a person, not an AI agent)');
    const current = await lockShipment(ctx.tx, { id: i.shipmentId });
    if (!current) throw new NotFound('shipment', i.shipmentId);
    if (current.confirmedAt) throw new Conflict('this shipment is already confirmed');
    const items = (await itemsOf(ctx.tx, [current.id])).map((x) => x.id);
    await archiveItems(ctx.tx, items, ctx.now);
    await updateShipment(ctx.tx, current.id, { archivedAt: ctx.now });
    ctx.emit('shipments.shipment.rejected', { shipmentId: current.id }, current.clientId);
    return {
      result: { id: current.id },
      audit: {
        objectType: 'shipment',
        objectId: current.id,
        clientId: current.clientId,
        before: current,
        after: { archivedAt: ctx.now, reason: i.reason, decision: 'rejected', items },
      },
    };
  },
});
