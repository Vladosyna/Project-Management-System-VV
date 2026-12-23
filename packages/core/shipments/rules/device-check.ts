// E4 AC3, roadmap January "registry reconciliation report": what the three records of a store's devices say about each
// other — the list in OCS (packing list, as-built), the device platform, and the shipments that arrived. Pure.
export const DEVICE_CHECK_KINDS = [
  /** The platform lists it at the store; nobody registered it in OCS. */
  'not_registered',
  /** Registered at the store; the platform no longer lists it, or never did. */
  'not_on_platform',
  /** Arrived with a shipment; not in the device list of any store. */
  'arrived_not_listed',
  /** Arrived with a shipment for this store; listed at another one. */
  'listed_elsewhere',
  /** Arrived with its device ID only; the factory list with its serial number is not loaded yet (D-77). */
  'no_serial',
] as const;
export type DeviceCheckKind = (typeof DEVICE_CHECK_KINDS)[number];

export interface ListedDevice {
  readonly siteId: string;
  readonly projectId: string;
  readonly sn: string;
  readonly model: string;
  readonly status: string;
  readonly registeredAt: Date | null;
  readonly syncedAt: Date | null;
}
export interface ArrivedDevice {
  /** Null while nobody knows the store of a device sent for several (D-81): nothing to compare yet. */
  readonly siteId: string | null;
  readonly sn: string | null;
  readonly deviceId: string | null;
  readonly model: string | null;
  readonly awb: string;
}
export interface Finding {
  readonly siteId: string;
  readonly kind: DeviceCheckKind;
  /** The serial number, or the device ID where only that is known. */
  readonly code: string;
  readonly model: string | null;
  readonly awb: string | null;
  /** listed_elsewhere: the Project ID of the store that has it. */
  readonly otherStore: string | null;
}

export function deviceFindings(input: {
  /** Active devices of every store, also of stores that are not checked: a device may be listed there. */
  readonly devices: readonly ListedDevice[];
  /** Devices of delivered shipments that still belong to the store, spares left out. */
  readonly arrived: readonly ArrivedDevice[];
}): Finding[] {
  const { devices, arrived } = input;
  // One sync gives every device it lists the same moment; an older one was not listed the last time.
  const lastSync = new Map<string, number>();
  for (const d of devices) {
    const at = d.syncedAt?.getTime();
    if (at !== undefined) lastSync.set(d.siteId, Math.max(at, lastSync.get(d.siteId) ?? 0));
  }
  const bySn = new Map(devices.map((d) => [d.sn.toUpperCase(), d]));
  const found: Finding[] = [];
  for (const d of devices) {
    const last = lastSync.get(d.siteId);
    // A store the platform never answered for cannot be compared with it.
    if (last === undefined) continue;
    const listed = d.syncedAt?.getTime() === last;
    const base = { siteId: d.siteId, code: d.sn, model: d.model, awb: null, otherStore: null };
    if (listed && d.registeredAt === null) found.push({ ...base, kind: 'not_registered' });
    if (!listed && d.registeredAt !== null && d.status !== 'lost')
      found.push({ ...base, kind: 'not_on_platform' });
  }
  for (const a of arrived) {
    const code = a.sn ?? a.deviceId;
    if (code === null || a.siteId === null) continue;
    const base = { siteId: a.siteId, code, model: a.model, awb: a.awb, otherStore: null };
    const at = a.sn === null ? undefined : bySn.get(a.sn.toUpperCase());
    if (a.sn === null) found.push({ ...base, kind: 'no_serial' });
    else if (!at) found.push({ ...base, kind: 'arrived_not_listed' });
    else if (at.siteId !== a.siteId)
      found.push({ ...base, kind: 'listed_elsewhere', otherStore: at.projectId });
  }
  return found;
}
