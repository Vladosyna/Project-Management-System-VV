// Several addresses of the device platform with one account (Vlad, 24 Dec: eu and retail.europe). A store keeps only its
// mall's ID, so each request goes to the address that lists that mall; the stores/areas of a mall live on the same one.
// One address that fails does not stop the others: its malls are simply not found in that run.
import { PlatformError, type DevicePlatform } from './client.ts';

export function combinePlatforms(platforms: readonly DevicePlatform[]): DevicePlatform {
  const [only] = platforms;
  if (only === undefined) throw new Error('no device platform address');
  if (platforms.length === 1) return only;
  const owner = new Map<string, DevicePlatform>();

  async function learn() {
    const lists = await Promise.allSettled(platforms.map((p) => p.malls()));
    lists.forEach((r, i) => {
      const p = platforms[i];
      if (r.status === 'fulfilled' && p) for (const m of r.value) owner.set(m.plazaUnid, p);
    });
    return lists;
  }

  async function find(unid: string) {
    if (!owner.has(unid)) await learn();
    const p = owner.get(unid);
    if (!p) throw new PlatformError('mall not on any reachable platform address');
    return p;
  }

  return {
    async malls() {
      const lists = await learn();
      if (lists.every((r) => r.status === 'rejected'))
        throw new PlatformError('no platform address reachable');
      return lists.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
    },
    async areas(mallUnid) {
      const p = await find(mallUnid);
      const areas = await p.areas(mallUnid);
      for (const a of areas) owner.set(a.plazaUnid, p);
      return areas;
    },
    gates: async (plazaUnid) => (await find(plazaUnid)).gates(plazaUnid),
    devices: async (plazaUnid) => (await find(plazaUnid)).devices(plazaUnid),
  };
}
