// installers.point.read — PC (D-81, D-83): the installer reads the label of the camera it put at a point of its own job. This
// installs nothing in OCS: the PM confirms it. A later reading of the same point replaces an earlier one.
import { z } from 'zod';
import { defineCommand, Forbidden, NotFound } from '../../kernel/index.ts';
import { installersPermissions } from '../permissions.ts';
import { insertReading, ownPoints } from '../repository.ts';

export const readPoint = defineCommand({
  name: 'installers.point.read',
  permission: installersPermissions.readPoint,
  input: z.object({
    jobId: z.uuid(),
    pointId: z.uuid(),
    code: z.string().trim().min(1).max(500),
    note: z.string().trim().min(1).max(500).nullable().default(null),
  }),
  describe: (i) => `Read the camera at point ${i.pointId}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined) throw new Forbidden('the installer reads the label in person');
    const point = (await ownPoints(ctx.tx, i.jobId)).find((p) => p.id === i.pointId);
    if (!point) throw new NotFound('installation point', i.pointId);
    const { siteId, clientId } = point;
    const row = { ...i, id: ctx.newId(), siteId, clientId, createdBy: ctx.actor.id, createdAt: ctx.now };
    await insertReading(ctx.tx, row);
    return {
      result: { id: row.id },
      audit: { objectType: 'installer_reading', objectId: row.id, clientId, before: null, after: row },
    };
  },
});
