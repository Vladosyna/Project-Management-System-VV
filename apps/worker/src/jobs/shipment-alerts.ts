// Shipment alerts job — domain/rules.md R2 (not received 3 days after ETA, no arrival confirmation) and R28 (held in
// customs), D-34 N3, both P1. Hourly: raises an internal action per store the shipment serves (owner: the project's
// PM) and withdraws it once the shipment arrives, clears customs or is no longer late. Idempotent through the ref.
import { systemActor, type Kernel } from '@ocs/core/kernel';
import { alerts } from '@ocs/core/shipments';
import { raiseAlert, resolveAlert } from '@ocs/core/work';

export const shipmentRef = (rule: 'R2' | 'R28', shipmentId: string, siteId: string) =>
  `${rule}:${shipmentId}:${siteId}`;

const TITLE = {
  R2: 'not received 3 days after the ETA — check with the carrier and the consignee, or confirm arrival (R2)',
  R28: 'held in customs — resolve the customs issue with the carrier (R28)',
} as const;

export async function runShipmentAlertsJob(kernel: Pick<Kernel, 'execute' | 'read'>) {
  const actor = systemActor('shipment-alerts');
  const shipments = await kernel.read(alerts, actor, {});
  const raise: { siteId: string; ref: string; title: string; level: 'P1' }[] = [];
  const clear: string[] = [];
  for (const s of shipments) {
    for (const rule of ['R2', 'R28'] as const) {
      const ref = shipmentRef(rule, s.id, s.siteId);
      if (rule === 'R2' ? s.r2 : s.r28)
        raise.push({
          siteId: s.siteId,
          ref,
          level: 'P1',
          title: `${s.projectId}: shipment ${s.carrier} ${s.awb} ${TITLE[rule]}`,
        });
      else clear.push(ref);
    }
  }
  // The alert commands take at most 1000 entries per call.
  let raised = 0;
  let withdrawn = 0;
  for (let n = 0; n < raise.length; n += 1000)
    raised += (await kernel.execute(raiseAlert, actor, { alerts: raise.slice(n, n + 1000) }, 'system'))
      .created.length;
  for (let n = 0; n < clear.length; n += 1000) {
    const refs = clear.slice(n, n + 1000);
    const reason = 'Shipment arrived or no longer late';
    withdrawn += (await kernel.execute(resolveAlert, actor, { refs, reason }, 'system')).withdrawn.length;
  }
  return { raised, withdrawn };
}
