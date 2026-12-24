// devices.network.save / devices.clientNetwork.set — I10 (D-87): what a store's firewall must let the sensors reach. The list
// of one platform and region is saved whole and replaces the one in force, which stays as history. The addresses are internal
// to the company: they are entered here and are never in the code. The plain HTTP upload ports are refused.
// A person only: a market's IT opens its firewall by this list.
import { z } from 'zod';
import { defineCommand, Forbidden, NotFound, ValidationFailed } from '../../kernel/index.ts';
import { devicesPermissions } from '../permissions.ts';
import {
  activeClient,
  archiveNetwork,
  insertClientNetwork,
  insertNetwork,
  NETWORK_PLATFORMS,
  NETWORK_PURPOSES,
  networkInForce,
  replaceClientNetwork,
} from '../repository.ts';

/** Upload over plain HTTP: not given to clients (D-87). */
export const PLAIN_HTTP_PORTS: readonly number[] = [60806, 60807, 60808];

const region = z.string().trim().min(1).max(60);
const host = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/,
    'a host name, without https:// or a path',
  );

export const saveNetwork = defineCommand({
  name: 'devices.network.save',
  permission: devicesPermissions.saveNetwork,
  input: z.object({
    platform: z.enum(NETWORK_PLATFORMS),
    region,
    lines: z
      .array(
        z.object({
          purpose: z.enum(NETWORK_PURPOSES),
          hosts: z.array(host).min(1).max(10),
          ip: z.ipv4(),
          ports: z
            .array(z.int().min(1).max(65_535))
            .min(1)
            .max(20)
            .refine(
              (ports) => !ports.some((p) => PLAIN_HTTP_PORTS.includes(p)),
              'D-87: the plain HTTP upload ports are not given to clients',
            ),
          note: z.string().trim().min(1).max(500).optional(),
        }),
      )
      .min(1)
      .max(20)
      .refine(
        (lines) => new Set(lines.map((l) => `${l.purpose} ${l.ip}`)).size === lines.length,
        'one line per purpose and IP address',
      ),
  }),
  describe: (i) => `Save the firewall list: ${i.platform}, ${i.region}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined) throw new Forbidden('devices.network.save (a person only)');
    const before = await networkInForce(ctx.tx, i.platform, i.region);
    await archiveNetwork(
      ctx.tx,
      before.map((l) => l.id),
      ctx.now,
    );
    const rows = i.lines.map(({ ports, note, ...l }) => ({
      ...{ id: ctx.newId(), platform: i.platform, region: i.region, ...l, note: note ?? null },
      ports: [...new Set(ports)].sort((a, b) => a - b),
      ...{ recordedBy: ctx.actor.id, createdAt: ctx.now },
    }));
    await insertNetwork(ctx.tx, rows);
    return {
      result: { saved: rows.length, replaced: before.length },
      audit: {
        objectType: 'network',
        objectId: `${i.platform}/${i.region}`,
        clientId: null,
        before,
        after: rows,
      },
    };
  },
});

export const setClientNetwork = defineCommand({
  name: 'devices.clientNetwork.set',
  permission: devicesPermissions.setClientNetwork,
  input: z.object({
    clientId: z.uuid(),
    countryCode: z.string().regex(/^[A-Z]{2}$/, 'ISO 3166-1 alpha-2'),
    platform: z.enum(NETWORK_PLATFORMS),
    region,
  }),
  describe: (i) => `Stores in ${i.countryCode} report to ${i.platform}, ${i.region}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined) throw new Forbidden('devices.clientNetwork.set (a person only)');
    if (!(await activeClient(ctx.tx, i.clientId))) throw new NotFound('client', i.clientId);
    const [line] = await networkInForce(ctx.tx, i.platform, i.region);
    if (!line)
      throw new ValidationFailed([
        { path: 'region', message: 'no firewall list for this platform and region' },
      ]);
    const before = await replaceClientNetwork(ctx.tx, i, ctx.now);
    // The region as the list spells it.
    const row = { id: ctx.newId(), ...i, region: line.region, setBy: ctx.actor.id, createdAt: ctx.now };
    await insertClientNetwork(ctx.tx, row);
    return {
      result: { id: row.id },
      audit: {
        objectType: 'client_network',
        objectId: row.id,
        clientId: i.clientId,
        before: before ?? null,
        after: row,
      },
    };
  },
});
