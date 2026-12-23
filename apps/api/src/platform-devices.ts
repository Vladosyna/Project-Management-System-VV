// D-77: the devices the platform shipped between two days, for a person to look at and load as the factory list.
// Nothing is saved here: `shipments.deviceCode.import` does that, and only for a person.
import type { Actor } from '@ocs/contracts';
import type { Kernel } from '@ocs/core/kernel';
import { checkCodes } from '@ocs/core/shipments';
import { PlatformStorageError, type PlatformStorage, type ShippedDevice } from '../../worker/src/index.ts';

const MAX_DAYS = 31;
const DAY_MS = 86_400_000;

/** The days from `from` to `to`, both included; null when they are not dates, reversed or more than 31. */
export function daysBetween(from: string | undefined, to: string | undefined): string[] | null {
  const at = [from, to].map((v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? Date.parse(v) : Number.NaN));
  const [first = Number.NaN, last = Number.NaN] = at;
  const count = (last - first) / DAY_MS + 1;
  if (!(count >= 1 && count <= MAX_DAYS)) return null;
  return Array.from({ length: count }, (_, n) => new Date(first + n * DAY_MS).toISOString().slice(0, 10));
}

export async function platformDevices(
  kernel: Kernel,
  storage: PlatformStorage | undefined,
  actor: Actor,
  range: { readonly from: string | undefined; readonly to: string | undefined },
): Promise<{ status: 200 | 400 | 502 | 503; body: { devices: ShippedDevice[] } | { error: string } }> {
  // The same people who may look a code up in the factory list; refused before anything is asked of the platform.
  await kernel.read(checkCodes, actor, { codes: ['-'] });
  if (!storage) return { status: 503, body: { error: 'the platform is not connected' } };
  const days = daysBetween(range.from, range.to);
  if (!days) return { status: 400, body: { error: `from and to: at most ${String(MAX_DAYS)} days` } };
  try {
    const devices = [];
    // One day after the other: their list is stable only within a day, and their server is shared.
    for (const day of days) devices.push(...(await storage.shippedOn(day)));
    return { status: 200, body: { devices } };
  } catch (err) {
    if (!(err instanceof PlatformStorageError)) throw err;
    console.warn(JSON.stringify({ level: 'warn', msg: 'platform storage', error: err.message }));
    return { status: 502, body: { error: 'the platform did not answer' } };
  }
}
