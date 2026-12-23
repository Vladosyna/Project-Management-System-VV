// shipments.device.recordMovement — E14 (Vlad's item 5 on #161): record where a device goes and why, from a scanned label
// code or the SN typed in (matched without case through device_code). Installation and replacements need the store,
// a shipment purpose needs the shipment (as the 0034 checks); the store's client is taken from the store. The latest
// movement says where the device is now. A person only; an AI agent proposes it (D-58).
import { z } from 'zod';
import { defineCommand, Forbidden, NotFound, RuleViolation, ValidationFailed } from '../../kernel/index.ts';
import { shipmentsPermissions } from '../permissions.ts';
import {
  activeSites,
  DEVICE_MOVE_PURPOSES,
  deviceByCode,
  insertMovement,
  lockShipment,
} from '../repository.ts';

const AT_A_STORE: readonly string[] = ['installation', 'replacement_out', 'replacement_in'];

export const recordMovement = defineCommand({
  name: 'shipments.device.recordMovement',
  permission: shipmentsPermissions.recordMovement,
  input: z.object({
    code: z.string().trim().min(1).max(100),
    purpose: z.enum(DEVICE_MOVE_PURPOSES),
    siteId: z.uuid().optional(),
    shipmentId: z.uuid().optional(),
    note: z.string().trim().min(1).max(500).optional(),
    via: z.enum(['scan', 'web']),
  }),
  describe: (i) => `Record device ${i.code}: ${i.purpose}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden(
        'shipments.device.recordMovement (an AI agent proposes it with work.proposal.create; a person accepts)',
      );
    if (AT_A_STORE.includes(i.purpose) && !i.siteId)
      throw new ValidationFailed([{ path: 'siteId', message: `required for ${i.purpose}` }]);
    if (i.purpose === 'shipment' && !i.shipmentId)
      throw new ValidationFailed([{ path: 'shipmentId', message: 'required for a shipment' }]);
    const device = await deviceByCode(ctx.tx, i.code.toUpperCase());
    if (!device) throw new NotFound('device_code', i.code);
    const shipped = i.shipmentId ? await lockShipment(ctx.tx, { id: i.shipmentId }) : undefined;
    if (i.shipmentId && !shipped) throw new NotFound('shipment', i.shipmentId);
    const store = i.siteId ? (await activeSites(ctx.tx, [i.siteId]))[0] : undefined;
    if (i.siteId && !store) throw new NotFound('site', i.siteId);
    if (store && shipped?.clientId && shipped.clientId !== store.clientId)
      throw new RuleViolation('E14', 'the store and the shipment belong to different clients');
    const row = {
      id: ctx.newId(),
      sn: device.sn,
      scannedCode: i.code,
      purpose: i.purpose,
      clientId: store?.clientId ?? shipped?.clientId ?? null,
      siteId: store?.id ?? null,
      shipmentId: shipped?.id ?? null,
      note: i.note ?? null,
      recordedBy: ctx.actor.id,
      recordedVia: i.via,
      recordedAt: ctx.now,
    };
    await insertMovement(ctx.tx, row);
    ctx.emit(
      'shipments.device.moved',
      { sn: device.sn, purpose: i.purpose, siteId: row.siteId },
      row.clientId,
    );
    return {
      result: { sn: device.sn, model: device.model },
      audit: {
        objectType: 'device_movement',
        objectId: row.id,
        clientId: row.clientId,
        before: null,
        after: row,
      },
    };
  },
});
