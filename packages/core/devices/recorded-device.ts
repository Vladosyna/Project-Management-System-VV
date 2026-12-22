// D-69 (4): is this device already registered on this store with every value given? Used to drop repeated AI proposals.
import type { CommandContext } from '../kernel/index.ts';
import { normaliseMac } from './mac.ts';
import { siteDevicesWithGates } from './repository.ts';

const COMPARED = ['model', 'firmware', 'switchName', 'switchPort', 'ip', 'status'] as const;

export async function recordedDevice(
  tx: CommandContext['tx'],
  claims: { readonly siteId: string; readonly sn: string; readonly mac?: string | undefined } & Readonly<
    Partial<Record<(typeof COMPARED)[number], string | undefined>>
  >,
): Promise<string | undefined> {
  const found = (await siteDevicesWithGates(tx, claims.siteId)).devices.find(
    (d) => d.registeredAt !== null && d.sn.toUpperCase() === claims.sn.toUpperCase(),
  );
  if (!found) return undefined;
  const same =
    COMPARED.every((k) => claims[k] === undefined || claims[k] === found[k]) &&
    (claims.mac === undefined || normaliseMac(claims.mac) === found.mac);
  return same ? found.id : undefined;
}
