// D-77: scanned or typed codes matched with the factory list (device_code), which pairs the serial number in the QR code with
// the device ID of the platform, and with the devices registered in OCS, which give the MAC when the list has none.
import {
  codesMatching,
  linkItem,
  registeredDevices,
  shippedDevices,
  waitingItems,
  type Tx,
} from './repository.ts';
import { bareCode, codeWords, isDeviceId } from './rules/label.ts';

export interface ReadCode {
  /** What was scanned or typed. */
  readonly code: string;
  /** The serial number of the camera; null only for a device ID nobody knows yet. */
  readonly sn: string | null;
  /** The device ID of the platform; null until a factory list gives it. */
  readonly deviceId: string | null;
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
      listed.find((x) => mine.has(x.deviceId.toUpperCase())) ??
      listed.find((x) => mine.has(x.sn.toUpperCase()));
    const device = registered.find((d) => mine.has(d.sn.toUpperCase()));
    if (pair) return { ...pair, code };
    if (device) return { ...device, code, deviceId: null };
    const bare = bareCode(code);
    const known = isDeviceId(bare) ? { sn: null, deviceId: bare } : { sn: bare, deviceId: null };
    return { code, ...known, model: null, mac: null };
  });
  const once = [...new Map(read.map((r) => [(r.sn ?? r.deviceId ?? '').toUpperCase(), r])).values()];
  const noMac = once.flatMap((r) => (r.sn && !r.mac ? [r.sn.toUpperCase()] : []));
  const macs = new Map((await registeredDevices(tx, noMac)).map((d) => [d.sn.toUpperCase(), d.mac]));
  return once.map(({ code, deviceId, sn, model, mac }) => ({
    ...{ code, deviceId, sn, model },
    mac: mac ?? (sn ? (macs.get(sn.toUpperCase()) ?? null) : null),
  }));
}

/** After a list is loaded: devices shipped with only one of the two numbers get the other. */
export async function linkWaiting(tx: Tx) {
  const waiting = await waitingItems(tx);
  const read = new Map(
    (
      await readCodes(
        tx,
        waiting.map((w) => w.known),
      )
    ).map((r) => [r.code, r]),
  );
  const linked: { deviceId: string; sn: string; awb: string }[] = [];
  const refused: { deviceId: string; sn: string; reason: string }[] = [];
  for (const item of waiting) {
    const { sn, deviceId, model } = read.get(item.known) ?? {};
    if (!sn || !deviceId) continue;
    const other = (await shippedDevices(tx, [sn.toUpperCase(), deviceId.toUpperCase()])).find(
      (x) => x.id !== item.id,
    );
    if (other) refused.push({ deviceId, sn, reason: `already in shipment ${other.awb}` });
    else {
      await linkItem(tx, item.id, { sn, deviceId, ...(model ? { model } : {}) });
      linked.push({ deviceId, sn, awb: item.awb });
    }
  }
  return { linked, refused };
}
