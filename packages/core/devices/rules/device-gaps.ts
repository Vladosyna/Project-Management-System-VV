// D-98: what an engineer checks in a store's cameras, from the last reading of the device platform: cameras offline, and
// cameras only the platform or only OCS knows. A store never read has nothing to compare.
export interface ReadDevice {
  readonly platformStatus: 'online' | 'offline' | 'disabled' | null;
  readonly offlineSince: Date | null;
  readonly syncedAt: Date | null;
  readonly registeredAt: Date | null;
}
const time = (d: Date | null) => d?.getTime() ?? 0;

/** Null: nothing to check. */
export function deviceGaps(devices: readonly ReadDevice[]) {
  // One reading writes the same moment on every camera the platform lists.
  const last = Math.max(0, ...devices.map((d) => time(d.syncedAt)));
  if (last === 0) return null;
  const listed = devices.filter((d) => time(d.syncedAt) === last);
  const offline = listed.filter((d) => d.platformStatus === 'offline');
  const notInOcs = listed.filter((d) => d.registeredAt === null).length;
  // Registered after that reading: the next one tells.
  const notOnPlatform = devices.filter(
    (d) => time(d.syncedAt) < last && d.registeredAt !== null && time(d.registeredAt) < last,
  ).length;
  if (offline.length + notInOcs + notOnPlatform === 0) return null;
  const since = offline.flatMap((d) => d.offlineSince?.getTime() ?? []);
  return {
    cameras: listed.filter((d) => d.platformStatus !== 'disabled').length,
    offline: offline.length,
    /** The camera offline longest. */
    offlineSince: since.length > 0 ? new Date(Math.min(...since)).toISOString() : null,
    notInOcs,
    notOnPlatform,
    readAt: new Date(last).toISOString(),
  };
}
