// devices.zone.plan, devices.zone.withdraw — D-82: a mall is one project; its stores, areas and entrances are zones. A person
// may write one down before the platform knows it, so that installation points can name it. The sync takes it over when the
// platform lists a zone of the same kind and name. Only a planned zone no point uses can be taken out (archived).
import { z } from 'zod';
import { Conflict, defineCommand, NotFound } from '../../kernel/index.ts';
import { devicesPermissions } from '../permissions.ts';
import { activeZonesOf, archiveZones, findPlatformSite, insertZones, pointsInZone } from '../repository.ts';
import { sameZone } from '../zone-name.ts';

export const planZone = defineCommand({
  name: 'devices.zone.plan',
  permission: devicesPermissions.planZone,
  input: z.object({
    siteId: z.uuid(),
    /** A store or area of the mall, or a gate. */
    kind: z.enum(['area', 'gate']),
    name: z.string().trim().min(1).max(200),
    /** Gates only: on the mall's outer boundary. */
    entrance: z.boolean().default(false),
  }),
  describe: (i) => `Plan zone ${i.name}`,
  handle: async (ctx, i) => {
    const project = await findPlatformSite(ctx.tx, i.siteId);
    if (!project) throw new NotFound('site', i.siteId);
    if ((await activeZonesOf(ctx.tx, project.id)).some((x) => sameZone(x, i)))
      throw new Conflict('this project already has a zone of this name');
    const row = {
      ...{ id: ctx.newId(), clientId: project.clientId, siteId: project.id, platformRef: null },
      ...{ kind: i.kind, name: i.name, entrance: i.kind === 'gate' && i.entrance, createdAt: ctx.now },
    };
    await insertZones(ctx.tx, [row]);
    return {
      result: { id: row.id },
      audit: { objectType: 'zone', objectId: row.id, clientId: row.clientId, before: null, after: row },
    };
  },
});

export const withdrawZone = defineCommand({
  name: 'devices.zone.withdraw',
  permission: devicesPermissions.withdrawZone,
  input: z.object({ siteId: z.uuid(), zoneId: z.uuid() }),
  describe: (i) => `Take planned zone ${i.zoneId} out`,
  handle: async (ctx, i) => {
    const project = await findPlatformSite(ctx.tx, i.siteId);
    const zone = (await activeZonesOf(ctx.tx, i.siteId)).find((x) => x.id === i.zoneId);
    if (!project || !zone) throw new NotFound('zone', i.zoneId);
    if (zone.platformRef !== null) throw new Conflict('this zone comes from the platform; change it there');
    const points = await pointsInZone(ctx.tx, zone.id);
    if (points.length > 0)
      throw new Conflict(`installation points ${points.join(', ')} are in this zone; move them first`);
    await archiveZones(ctx.tx, [zone.id], ctx.now);
    return {
      result: { id: zone.id },
      audit: {
        ...{ objectType: 'zone', objectId: zone.id, clientId: project.clientId },
        ...{ before: zone, after: { archivedAt: ctx.now } },
      },
    };
  },
});
