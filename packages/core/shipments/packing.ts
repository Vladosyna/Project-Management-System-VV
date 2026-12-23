// D-77: scanned or typed codes matched with the factory list (device_code) and with the devices registered in OCS, which give
// the MAC when the list has none. One device per serial number, in the order of scanning.
import { codesMatching, macsOfDevices } from './repository.ts';
import { codeWords } from './rules/label.ts';

export interface ReadCode {
  /** What was scanned or typed. */
  readonly code: string;
  /** The serial number of the list; for an unknown code, the code as it is. */
  readonly sn: string;
  readonly model: string | null;
  readonly mac: string | null;
  readonly known: boolean;
}

export async function readCodes(
  tx: Parameters<typeof codesMatching>[0],
  codes: readonly string[],
): Promise<ReadCode[]> {
  if (codes.length === 0) return [];
  const words = codes.map(codeWords);
  const listed = await codesMatching(tx, [...new Set(words.flat())]);
  const read = codes.map((code, i): ReadCode => {
    const mine = words[i] ?? [];
    const hit =
      listed.find((x) => mine.includes(x.labelCode.toUpperCase())) ??
      listed.find((x) => mine.includes(x.sn.toUpperCase()));
    return hit
      ? { code, sn: hit.sn, model: hit.model, mac: hit.mac, known: true }
      : { code, sn: code.trim(), model: null, mac: null, known: false };
  });
  const once = [...new Map(read.map((r) => [r.sn.toUpperCase(), r])).values()];
  const macs = await macsOfDevices(
    tx,
    once.map((r) => r.sn.toUpperCase()),
  );
  return once.map((r) => ({ ...r, mac: r.mac ?? macs.get(r.sn.toUpperCase()) ?? null }));
}
