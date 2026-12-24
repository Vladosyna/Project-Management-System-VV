// Factory list job (D-86, D-77): once a day, the devices the platform shipped in the last days go into the factory list, as the
// system actor and through the same command as a list a person loads. A known pair stays; one that disagrees is counted,
// never overwritten. The days overlap, so a late entry or a missed run is caught up. A day that fails does not stop the others.
// Logs carry counts, never device numbers.
import { systemActor, type Kernel } from '@ocs/core/kernel';
import { importDeviceCodes } from '@ocs/core/shipments';
import type { PlatformStorage } from '../adapters/platform-storage/index.ts';

/** Days read again each time, today included. */
export const DAYS_BACK = 14;
const DAY_MS = 86_400_000;

export async function runDeviceListJob(
  kernel: Pick<Kernel, 'execute'>,
  storage: PlatformStorage,
  now: () => Date = () => new Date(),
) {
  const actor = systemActor('device-list');
  const run = { days: 0, devices: 0, added: 0, macsAdded: 0, linked: 0, conflicts: 0, failed: 0 };
  for (let back = DAYS_BACK - 1; back >= 0; back--) {
    const day = new Date(now().getTime() - back * DAY_MS).toISOString().slice(0, 10);
    try {
      const devices = await storage.shippedOn(day);
      run.days += 1;
      run.devices += devices.length;
      if (devices.length === 0) continue;
      const codes = devices.map(({ sn, deviceId, model, mac }) => ({
        ...{ sn, deviceId },
        ...(model ? { model } : {}),
        ...(mac ? { mac } : {}),
      }));
      const input = { codes, source: 'factory_list' as const };
      const done = await kernel.execute(importDeviceCodes, actor, input, 'system');
      run.added += done.added;
      run.macsAdded += done.macsAdded;
      run.linked += done.linked;
      run.conflicts += done.conflicts.length;
    } catch {
      run.failed += 1;
    }
  }
  return run;
}
