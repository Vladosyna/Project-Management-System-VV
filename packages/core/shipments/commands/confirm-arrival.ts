// shipments.shipment.confirmArrival — R2 (domain/rules.md §2): a person confirms the shipment arrived, with the day.
// Clears R2 and R28.
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound } from '../../kernel/index.ts';
import { shipmentsPermissions } from '../permissions.ts';
import { lockShipment, updateShipment } from '../repository.ts';

export const confirmArrival = defineCommand({
  name: 'shipments.shipment.confirmArrival',
  permission: shipmentsPermissions.confirmArrival,
  input: z.object({ shipmentId: z.uuid(), deliveredOn: z.iso.date() }),
  describe: (i) => `Confirm arrival of shipment ${i.shipmentId} on ${i.deliveredOn}`,
  handle: async (ctx, i) => {
    if (ctx.actor.kind !== 'staff' || ctx.actor.via !== undefined)
      throw new Forbidden(
        'shipments.shipment.confirmArrival (an AI agent proposes it with work.proposal.create; a person accepts)',
      );
    const current = await lockShipment(ctx.tx, { id: i.shipmentId });
    if (!current) throw new NotFound('shipment', i.shipmentId);
    if (current.status === 'delivered' && current.statusSource === 'manual')
      throw new Conflict('arrival is already confirmed');
    const set = {
      status: 'delivered' as const,
      deliveredOn: i.deliveredOn,
      customsIssue: null,
      statusSource: 'manual' as const,
      statusAt: ctx.now,
    };
    await updateShipment(ctx.tx, current.id, set);
    ctx.emit('shipments.shipment.arrived', { shipmentId: current.id }, current.clientId);
    return {
      result: { id: current.id },
      audit: {
        objectType: 'shipment',
        objectId: current.id,
        clientId: current.clientId,
        before: { status: current.status, deliveredOn: current.deliveredOn },
        after: set,
      },
    };
  },
});
