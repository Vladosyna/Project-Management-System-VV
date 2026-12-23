// D-31, I9 (D-58): which devices a known problem concerns. By model and firmware version, or by a batch: the model and
// the start of the SN, whatever the firmware. Pure.
/** Stored as the firmware of an issue that concerns every version of its batch. */
export const ANY_FIRMWARE = '*';

export function concerns(
  issue: { readonly model: string; readonly firmware: string; readonly snPrefix: string | null },
  device: { readonly model: string; readonly firmware: string | null; readonly sn: string },
): boolean {
  const same = (a: string, b: string) => a.trim().toUpperCase() === b.trim().toUpperCase();
  if (!same(issue.model, device.model)) return false;
  if (issue.snPrefix && !device.sn.trim().toUpperCase().startsWith(issue.snPrefix.trim().toUpperCase()))
    return false;
  return issue.firmware === ANY_FIRMWARE || issue.firmware === device.firmware;
}
