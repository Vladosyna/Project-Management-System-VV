// shipments.shipment.setDevices — D-81: the devices of a shipment, from the QR codes scanned or typed in: one list for all its
// stores; which store gets which device is known when it is installed. With a store, the list is that store's only (it was
// packed for it), and an empty one takes the store out, never the last one. D-77: the code is the serial number; the factory
// list gives the device ID and model, later if it does not know the code yet. What the new list leaves out is archived.
// D-80: codes may follow after the confirmation; the stores then stay as they are.
import { z } from 'zod';
import { Conflict, defineCommand, NotFound, RuleViolation, ValidationFailed } from '../../kernel/index.ts';
import { readCodes } from '../packing.ts';
import { shipmentsPermissions } from '../permissions.ts';
import {
  activeSites,
  archiveItems,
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
    /** Only when the sender packed devices for this very store. */
    siteId: z.uuid().optional(),
    codes: z.array(z.string().trim().min(1).max(500)).max(500),
  }),
  describe: (i) => `Set ${String(i.codes.length)} device(s) of shipment ${i.shipmentId}`,
  handle: async (ctx, i) => {
    const current = await lockShipment(ctx.tx, { id: i.shipmentId });
    if (!current) throw new NotFound('shipment', i.shipmentId);
    const store = i.siteId ? (await activeSites(ctx.tx, [i.siteId]))[0] : undefined;
    if (i.siteId && store?.clientId !== current.clientId) throw new NotFound('site of this client', i.siteId);
    const items = await itemsOf(ctx.tx, [current.id]);
    const stores = new Set(items.flatMap((x) => (x.siteId ? [x.siteId] : [])));
    if (i.siteId && current.confirmedAt && (i.codes.length === 0 || !stores.has(i.siteId)))
      throw new Conflict('this shipment is confirmed: its stores stay, only their codes can be added');
    if (i.siteId && i.codes.length === 0) {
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
    ).filter(
      (x) =>
        x.shipmentId !== current.id || (i.siteId !== undefined && x.siteId !== null && x.siteId !== i.siteId),
    );
    if (taken.length > 0)
      throw new ValidationFailed([
        {
          path: 'codes',
          message: `already in a shipment: ${taken.map((x) => `${x.sn ?? x.deviceId ?? ''} (${x.awb}${x.projectId ? `, ${x.projectId}` : ''})`).join(', ')}`,
        },
      ]);
    const same = (a: string | null, b: string | null) => a !== null && a.toUpperCase() === b?.toUpperCase();
    const isIn = (x: (typeof items)[number]) =>
      read.some((r) => same(r.sn, x.sn) || same(r.deviceId, x.deviceId));
    // The whole list: a device already in it keeps its row, so also the store it was packed for.
    const kept = i.siteId ? [] : items.filter(isIn);
    const gone = i.siteId
      ? items.filter((x) => x.siteId === i.siteId || (x.siteId === null && isIn(x)))
      : items.filter((x) => (x.sn ?? x.deviceId) !== null && !kept.includes(x));
    const row = (siteId: string | null) => ({
      ...{ id: ctx.newId(), clientId: current.clientId, shipmentId: current.id, siteId },
      ...{ sn: null, deviceId: null, model: null, createdAt: ctx.now },
    });
    const rows = read
      .filter((r) => !kept.some((x) => same(r.sn, x.sn) || same(r.deviceId, x.deviceId)))
      .map(({ sn, deviceId, model }) => ({ ...row(i.siteId ?? null), sn, deviceId, model }));
    // A store stays in the shipment when the last device packed for it leaves the list.
    const left = new Set(items.filter((x) => !gone.includes(x)).map((x) => x.siteId));
    const alone = i.siteId ? [] : [...stores].filter((id) => !left.has(id)).map((id) => row(id));
    await archiveItems(
      ctx.tx,
      gone.map((x) => x.id),
      ctx.now,
    );
    if (rows.length + alone.length > 0) await insertItems(ctx.tx, [...rows, ...alone]);
    const siteId = i.siteId ?? null;
    ctx.emit(
      'shipments.shipment.devicesSet',
      { shipmentId: current.id, siteId, devices: read.length },
      current.clientId,
    );
    return {
      result: { devices: read.length, notLinked: read.filter((r) => !r.deviceId || !r.sn).length },
      audit: {
        objectType: 'shipment',
        objectId: current.id,
        clientId: current.clientId,
        before: { siteId, devices: gone.map(({ sn, deviceId }) => ({ deviceId, sn })) },
        after: { siteId, devices: rows.map((r) => ({ deviceId: r.deviceId, sn: r.sn })) },
      },
    };
  },
});
