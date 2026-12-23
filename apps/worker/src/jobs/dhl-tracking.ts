// DHL tracking job (E14 AC2): asks DHL for the status and ETA of every open DHL shipment and records them as the system actor,
// through the same command and key as the push webhook. It needs only the API key, no address DHL can reach. DHL limits
// how often it may be asked (250 a day), so one run asks for a few shipments, one after another, and the next run goes on from there.
// Logs carry counts, never shipment numbers.
import { systemActor, type Kernel } from '@ocs/core/kernel';
import { recordTracking, tracked } from '@ocs/core/shipments';
import type { DhlTracking } from '../adapters/dhl-tracking/index.ts';

export const PER_RUN = 20;
const PAUSE_MS = 5_000;

export function dhlTrackingJob(
  kernel: Pick<Kernel, 'execute' | 'read'>,
  dhl: DhlTracking,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
) {
  const actor = systemActor('dhl-tracking');
  let last = '';
  return async () => {
    const all = await kernel.read(tracked, actor, { carrier: 'DHL' });
    const next = [...all.filter((awb) => awb > last), ...all.filter((awb) => awb <= last)].slice(0, PER_RUN);
    const run = { open: all.length, asked: 0, changed: 0, unknown: 0, failed: 0 };
    for (const awb of next) {
      if (run.asked > 0) await sleep(PAUSE_MS);
      run.asked += 1;
      last = awb;
      try {
        // People write the number with spaces; DHL does not.
        const found = await dhl.track(awb.replace(/\s/g, ''));
        if (!found) {
          run.unknown += 1;
          continue;
        }
        const { status, eta, deliveredOn, at } = found;
        const ms = at ? Date.parse(at) : Number.NaN;
        const description = found.description?.trim().slice(0, 500);
        const input = {
          ...{ carrier: 'DHL', awb, status, eta, deliveredOn },
          key: `dhl:${awb}:${at ?? ''}:${status}`,
          description: description === '' || description === undefined ? null : description,
          at: Number.isNaN(ms) ? null : new Date(ms).toISOString(),
        };
        if ((await kernel.execute(recordTracking, actor, input, 'system')).applied) run.changed += 1;
      } catch {
        // One shipment that fails does not stop the others; the next runs ask again.
        run.failed += 1;
      }
    }
    return run;
  };
}
