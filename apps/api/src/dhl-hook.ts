// POST /api/hooks/dhl — DHL Push webhook (UTAPI Push v1.2.5, E14 AC2, ocs-integration). DHL sends back the header
// token we gave at subscribe time; anything else is 401. `subscription.validate` → activate with the one-time secret;
// `subscription.push` → shipments.shipment.recordTracking per item, as the system actor (the one write path).
// Unknown or malformed messages and unknown AWBs → 200 and ignored, so DHL never retries junk. Bodies, tokens and
// secrets are never logged; only counts are.
import { systemActor, type Kernel } from '@ocs/core/kernel';
import { recordTracking } from '@ocs/core/shipments';
import { type DhlPush, hookTokenMatches, readPush } from '../../worker/src/index.ts';

export interface DhlHookOptions {
  /** From the secret store (OCS_DHL_HOOK_TOKEN); empty means every call is refused. */
  readonly token: string;
  /** OCS_DHL_HOOK_HEADER, default X-Ocs-Hook-Token. */
  readonly header: string;
  /** Without a push client (no DHL API key), validate messages are ignored. */
  readonly push?: DhlPush;
}

const isoOrNull = (at: string | null) => {
  const ms = at ? Date.parse(at) : Number.NaN;
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
};

export async function receiveDhlPush(
  kernel: Pick<Kernel, 'execute'>,
  options: DhlHookOptions,
  headerValue: string | undefined,
  body: unknown,
): Promise<{ status: 200 | 401 | 502; applied: number; ignored: number }> {
  if (!hookTokenMatches(headerValue, options.token)) return { status: 401, applied: 0, ignored: 0 };
  const message = readPush(body);
  if (message.kind === 'validate') {
    if (!options.push) return { status: 200, applied: 0, ignored: 1 };
    try {
      await options.push.activate(message.subscriptionId, message.secret);
      return { status: 200, applied: 1, ignored: 0 };
    } catch {
      return { status: 502, applied: 0, ignored: 0 };
    }
  }
  if (message.kind !== 'push') return { status: 200, applied: 0, ignored: 1 };
  const actor = systemActor('dhl-push');
  let applied = 0;
  let ignored = 0;
  for (const item of message.items) {
    const tr = item.tracking;
    const description = tr.description?.trim().slice(0, 500);
    try {
      const r = await kernel.execute(
        recordTracking,
        actor,
        {
          carrier: 'DHL',
          awb: item.awb,
          key: item.key.slice(0, 300),
          status: tr.status,
          eta: tr.eta,
          deliveredOn: tr.deliveredOn,
          description: description === '' || description === undefined ? null : description,
          at: isoOrNull(tr.at),
        },
        'system',
      );
      if (r.applied) applied += 1;
      else ignored += 1;
    } catch {
      // Unknown AWB, or an item the command refuses: not DHL's to retry.
      ignored += 1;
    }
  }
  return { status: 200, applied, ignored };
}
