// shipments.shipment.recordTracking — E14 AC2 (D-34 N3): status and ETA from carrier tracking, applied automatically
// (trust: automatic) by the system actor. Idempotent (ocs-integration §2): the same update key, or an update older than
// the one applied, changes nothing. An arrival a person confirmed (R2) is never overwritten. Unknown AWB → NotFound.
import { z } from 'zod';
import { defineCommand, NotFound } from '../../kernel/index.ts';
import { shipmentsPermissions } from '../permissions.ts';
import { lockShipment, SHIPMENT_STATUSES, updateShipment } from '../repository.ts';

export const recordTracking = defineCommand({
  name: 'shipments.shipment.recordTracking',
  permission: shipmentsPermissions.recordTracking,
  input: z.object({
    carrier: z.string().trim().min(1).max(50),
    awb: z.string().trim().min(1).max(50),
    /** e.g. `dhl:<awb>:<time>:<status>` from the push receiver. */
    key: z.string().trim().min(1).max(300),
    status: z.enum(SHIPMENT_STATUSES),
    eta: z.iso.date().nullable(),
    deliveredOn: z.iso.date().nullable(),
    /** The carrier's short event text (no personal data). */
    description: z.string().trim().min(1).max(500).nullable(),
    at: z.iso.datetime({ offset: true }).nullable(),
  }),
  describe: (i) => `Tracking ${i.status} for ${i.carrier} shipment ${i.awb}`,
  handle: async (ctx, i) => {
    const current = await lockShipment(ctx.tx, { carrier: i.carrier, awb: i.awb });
    if (!current) throw new NotFound('shipment', `${i.carrier}:${i.awb}`);
    const at = i.at ? new Date(i.at) : ctx.now;
    // The carrier may move the ETA without a new event.
    const same = i.status === current.status && (i.eta ?? current.eta) === current.eta;
    const last = current.statusSource === 'tracking' ? current.statusAt : null;
    const stale =
      (same && (current.sourceRef === i.key || (last !== null && i.at === null))) ||
      (last !== null && (at < last || (same && at <= last))) ||
      (current.status === 'delivered' && current.statusSource === 'manual');
    const audit = { objectType: 'shipment', objectId: current.id, clientId: current.clientId };
    if (stale)
      return { result: { id: current.id, applied: false }, audit: { ...audit, before: null, after: null } };
    const delivered = i.status === 'delivered';
    const set = {
      status: i.status,
      eta: i.eta ?? current.eta,
      deliveredOn: delivered ? (i.deliveredOn ?? at.toISOString().slice(0, 10)) : null,
      customsIssue: i.status === 'customs_hold' ? (i.description ?? 'Held in customs') : null,
      statusSource: 'tracking' as const,
      statusAt: at,
      sourceRef: i.key,
    };
    await updateShipment(ctx.tx, current.id, set);
    if (set.status !== current.status)
      ctx.emit(
        'shipments.shipment.statusChanged',
        { shipmentId: current.id, status: set.status },
        current.clientId,
      );
    return {
      result: { id: current.id, applied: true },
      audit: {
        ...audit,
        before: { status: current.status, eta: current.eta, sourceRef: current.sourceRef },
        after: set,
      },
    };
  },
});
