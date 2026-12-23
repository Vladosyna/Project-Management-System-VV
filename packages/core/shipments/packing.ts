// D-77: scanned or typed codes matched with the factory list (device_code), which pairs the CPU number of the QR code with the
// serial number of the camera, and with the devices registered in OCS, which give the MAC when the list has none.
import {
  codesMatching,
  linkItem,
  registeredDevices,
  shippedDevices,
  waitingItems,
  type Tx,
} from './repository.ts';
import { codeWords } from './rules/label.ts';

export interface ReadCode {
  /** What was scanned or typed. */
  readonly code: string;
  /** The CPU number; for a code nobody knows yet, the code as it is. */
  readonly cpuCode: string | null;
  /** The serial number of the camera; null until a factory list gives it. */
  readonly sn: string | null;
  readonly model: string | null;
  readonly mac: string | null;
}

/** One device per code, in the order of scanning; the same device scanned twice counts once. */
export async function readCodes(tx: Tx, codes: readonly string[]): Promise<ReadCode[]> {
  if (codes.length === 0) return [];
  const words = codes.map(codeWords);
  const all = [...new Set(words.flat())];
  const [listed, registered] = [await codesMatching(tx, all), await registeredDevices(tx, all)];
  const read = codes.map((code, i): ReadCode => {
    const mine = new Set(words[i]);
    const pair =
      listed.find((x) => mine.has(x.labelCode.toUpperCase())) ??
      listed.find((x) => mine.has(x.sn.toUpperCase()));
    const device = registered.find((d) => mine.has(d.sn.toUpperCase()));
    if (pair) return { ...pair, code, cpuCode: pair.labelCode, mac: pair.mac ?? null };
    if (device) return { ...device, code, cpuCode: null };
    return { code, cpuCode: code.trim(), sn: null, model: null, mac: null };
  });
  const once = [...new Map(read.map((r) => [(r.sn ?? r.cpuCode ?? '').toUpperCase(), r])).values()];
  const noMac = once.flatMap((r) => (r.sn && !r.mac ? [r.sn.toUpperCase()] : []));
  const macs = new Map((await registeredDevices(tx, noMac)).map((d) => [d.sn.toUpperCase(), d.mac]));
  return once.map(({ code, cpuCode, sn, model, mac }) => ({
    ...{ code, cpuCode, sn, model },
    mac: mac ?? (sn ? (macs.get(sn.toUpperCase()) ?? null) : null),
  }));
}

/** After a list is loaded: the serial numbers of devices shipped earlier by CPU number only. */
export async function linkWaiting(tx: Tx) {
  const waiting = await waitingItems(tx);
  const linked: { cpuCode: string; sn: string; awb: string }[] = [];
  const refused: { labelCode: string; sn: string; reason: string }[] = [];
  for (const item of waiting) {
    const [read] = await readCodes(tx, [item.cpuCode]);
    if (!read?.sn) continue;
    const [other] = await shippedDevices(tx, [read.sn.toUpperCase()]);
    if (other)
      refused.push({ labelCode: item.cpuCode, sn: read.sn, reason: `SN already in shipment ${other.awb}` });
    else {
      await linkItem(tx, item.id, read.sn, read.model);
      linked.push({ cpuCode: item.cpuCode, sn: read.sn, awb: item.awb });
    }
  }
  return { linked, refused };
}
