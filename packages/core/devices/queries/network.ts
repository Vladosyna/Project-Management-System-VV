// devices.network.read — I10 (D-87): the firewall lists in force and which one a client's stores in a country use. Staff only.
import { z } from 'zod';
import { defineQuery, type QueryContext } from '../../kernel/index.ts';
import { devicesPermissions } from '../permissions.ts';
import { clientNetworks, marketFirewallLines, networkInForce } from '../repository.ts';

type Line = Awaited<ReturnType<typeof networkInForce>>[number];
const shown = ({ purpose, hosts, ip, ports, note }: Line) => ({ purpose, hosts, ip, ports, note });

export const network = defineQuery({
  name: 'devices.network.read',
  permission: devicesPermissions.network,
  input: z.object({}),
  handle: async (ctx) => {
    const lists = new Map<string, { platform: string; region: string; lines: ReturnType<typeof shown>[] }>();
    for (const l of await networkInForce(ctx.tx)) {
      const key = `${l.platform}/${l.region.toLowerCase()}`;
      const list = lists.get(key) ?? { platform: l.platform, region: l.region, lines: [] };
      list.lines.push(shown(l));
      lists.set(key, list);
    }
    const clients = await clientNetworks(ctx.tx);
    return {
      lists: [...lists.values()],
      clients: clients.map(({ clientId, countryCode, platform, region }) => ({
        ...{ clientId, countryCode, platform, region },
      })),
    };
  },
});

/** For the page of one store: the lines its firewall must open; null when nobody said which list it uses. */
export async function firewallOf(
  tx: QueryContext['tx'],
  store: { readonly clientId: string; readonly countryCode: string },
) {
  const [use] = await clientNetworks(tx, store);
  return use ? (await networkInForce(tx, use.platform, use.region)).map(shown) : null;
}

/** For the page of a market (D-87 (2)): what its stores' firewall must open; empty when no list is chosen for it. */
export const firewallOfMarket = (tx: QueryContext['tx']) => marketFirewallLines(tx);
