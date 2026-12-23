// shipments.shipment.setStores — D-81, E14 AC1: the stores a shipment serves, until it is confirmed: at least one, all of the
// shipment's client. Devices packed for a store that leaves stay in the shipment, for the others.
import { z } from 'zod';
import { Conflict, defineCommand, NotFound } from '../../kernel/index.ts';
import { shipmentsPermissions } from '../permissions.ts';
import {
  activeSites,
  archiveItems,
  insertItems,
  itemsOf,
  lockShipment,
  releaseItems,
} from '../repository.ts';

export const setShipmentStores = defineCommand({
  name: 'shipments.shipment.setStores',
  permission: shipmentsPermissions.setShipmentStores,
  input: z.object({ shipmentId: z.uuid(), siteIds: z.array(z.uuid()).min(1).max(500) }),
  describe: (i) => `Set the ${String(i.siteIds.length)} store(s) of shipment ${i.shipmentId}`,
  handle: async (ctx, i) => {
    const current = await lockShipment(ctx.tx, { id: i.shipmentId });
    if (!current) throw new NotFound('shipment', i.shipmentId);
    if (current.confirmedAt) throw new Conflict('this shipment is confirmed: its stores stay');
    const wanted = new Set(i.siteIds);
    const mine = (await activeSites(ctx.tx, [...wanted])).filter((s) => s.clientId === current.clientId);
    const unknown = [...wanted].find((id) => !mine.some((s) => s.id === id));
    if (unknown) throw new NotFound('site of this client', unknown);
    const items = await itemsOf(ctx.tx, [current.id]);
    const before = [...new Set(items.flatMap((x) => (x.siteId ? [x.siteId] : [])))];
    const out = items.filter((x) => x.siteId !== null && !wanted.has(x.siteId));
    const isDevice = (x: (typeof items)[number]) => (x.sn ?? x.deviceId) !== null;
    await archiveItems(
      ctx.tx,
      out.filter((x) => !isDevice(x)).map((x) => x.id),
      ctx.now,
    );
    await releaseItems(
      ctx.tx,
      out.filter(isDevice).map((x) => x.id),
    );
    const added = [...wanted].filter((id) => !before.includes(id));
    if (added.length > 0)
      await insertItems(
        ctx.tx,
        added.map((siteId) => ({
          ...{ id: ctx.newId(), clientId: current.clientId, shipmentId: current.id, siteId },
          createdAt: ctx.now,
        })),
      );
    const after = [...wanted];
    ctx.emit('shipments.shipment.storesSet', { shipmentId: current.id, siteIds: after }, current.clientId);
    return {
      result: { stores: after.length },
      audit: {
        objectType: 'shipment',
        objectId: current.id,
        clientId: current.clientId,
        before: { siteIds: before },
        after: { siteIds: after },
      },
    };
  },
});
