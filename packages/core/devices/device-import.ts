// E4 AC2 — a device list (packing list, as-built) against the registry: what each row would do. Pure, so that the preview
// and the import say the same, and a second run finds nothing left to do. R6: an SN on another project is never taken over.
import { z } from 'zod';
import { normaliseMac } from './mac.ts';
import { DEVICE_STATUSES } from './repository.ts';
import { duplicateSnRule } from './rules/duplicate-sn.config.ts';

const text = (max: number) => z.string().trim().min(1).max(max).optional();
/** One row of the list; what is empty in the list is left out and never clears a stored value. */
export const importRow = z.object({
  sn: z.string().trim().min(1).max(100),
  model: text(50),
  mac: text(30),
  firmware: text(50),
  switchName: text(100),
  switchPort: text(50),
  ip: text(45),
  /** For a device new to OCS only: a list never moves an existing one back. */
  status: z.enum(DEVICE_STATUSES).optional(),
});
export type ImportRow = z.infer<typeof importRow>;
export const importRows = z.array(importRow).min(1).max(1000);

const FIELDS = ['model', 'mac', 'firmware', 'switchName', 'switchPort', 'ip'] as const;
type Values = Partial<Record<(typeof FIELDS)[number], string>>;
export interface KnownDevice {
  readonly id: string;
  readonly siteId: string;
  readonly projectId: string;
  readonly sn: string;
  readonly model: string;
  readonly mac: string | null;
  readonly firmware: string | null;
  readonly switchName: string | null;
  readonly switchPort: string | null;
  readonly ip: string | null;
  readonly registeredAt: Date | null;
}
export interface PlannedRow {
  readonly sn: string;
  readonly outcome: 'new' | 'changed' | 'unchanged' | 'refused';
  /** The device it is, when OCS knows it on this project. */
  readonly deviceId: string | null;
  readonly changes: readonly { readonly field: string; readonly from: string | null; readonly to: string }[];
  readonly reason: string | null;
  /** To store. */
  readonly values: Values;
}

export function planImport(
  siteId: string,
  rows: readonly ImportRow[],
  known: readonly KnownDevice[],
): PlannedRow[] {
  const up = (s: string) => s.toUpperCase();
  const seen = new Set<string>();
  return rows.map((row) => {
    const refused = (reason: string): PlannedRow => ({
      sn: row.sn,
      outcome: 'refused',
      deviceId: null,
      changes: [],
      reason,
      values: {},
    });
    if (seen.has(up(row.sn))) return refused('twice in this list');
    seen.add(up(row.sn));
    const mac = row.mac === undefined ? undefined : normaliseMac(row.mac);
    if (row.mac !== undefined && mac === undefined) return refused(`"${row.mac}" is not a MAC address`);
    if (row.ip !== undefined && !z.union([z.ipv4(), z.ipv6()]).safeParse(row.ip).success)
      return refused(`"${row.ip}" is not an IP address`);
    const device = known.find((d) => up(d.sn) === up(row.sn));
    if (device && device.siteId !== siteId)
      return refused(`registered on ${device.projectId} (${duplicateSnRule.cite})`);
    if (!device && row.model === undefined) return refused('a new device needs its model');
    const values: Values = Object.fromEntries(
      FIELDS.flatMap((f) => {
        const v = f === 'mac' ? mac : row[f];
        return v === undefined ? [] : [[f, v]];
      }),
    );
    const changes = device
      ? FIELDS.flatMap((field) => {
          const to = values[field];
          return to === undefined || to === device[field] ? [] : [{ field, from: device[field], to }];
        })
      : [];
    const outcome = !device
      ? ('new' as const)
      : changes.length > 0 || device.registeredAt === null
        ? ('changed' as const)
        : ('unchanged' as const);
    return { sn: row.sn, outcome, deviceId: device?.id ?? null, changes, reason: null, values };
  });
}
