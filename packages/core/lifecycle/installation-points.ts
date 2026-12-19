import { InstallationPointInput, type InstallationPoint } from '@ocs/contracts';
import { z } from 'zod';
import { Conflict, defineCommand, defineQuery, NotFound } from '../kernel/index.ts';
import { lifecyclePermissions } from './permissions.ts';
import { findActiveSite, installationPointsOf, lockActiveSite, savePoint } from './repository.ts';

export const installationPoints = defineQuery({
  name: 'lifecycle.installationPoints.read',
  permission: lifecyclePermissions.readInstallationPoints,
  input: z.object({ siteId: z.uuid() }),
  handle: async (ctx, { siteId }): Promise<InstallationPoint[]> => {
    if (!(await findActiveSite(ctx.tx, siteId))) throw new NotFound('site', siteId);
    return installationPointsOf(ctx.tx, siteId);
  },
});

export const saveInstallationPoint = defineCommand({
  name: 'lifecycle.installationPoint.save',
  permission: lifecyclePermissions.saveInstallationPoint,
  input: InstallationPointInput,
  describe: (input) => `Save installation point ${input.pointCode} for site ${input.siteId}`,
  handle: async (ctx, { id, revision, siteId, ...details }) => {
    const site = await lockActiveSite(ctx.tx, siteId);
    if (!site) throw new NotFound('site', siteId);
    const points = await installationPointsOf(ctx.tx, siteId);
    const previous = points.find((point) => point.id === id);
    if (id && !previous) throw new NotFound('installation point', id);
    if (previous && previous.revision !== revision) throw new Conflict('The installation point has changed');
    if (
      points.some(
        (point) =>
          point.id !== id &&
          (point.pointCode.toLowerCase() === details.pointCode.toLowerCase() ||
            (details.actualSn && point.actualSn?.toLowerCase() === details.actualSn.toLowerCase())),
      )
    )
      throw new Conflict('Point code and actual serial number must be unique within this site');

    const next = { ...details, id: id ?? ctx.newId(), siteId, revision: ctx.newId() };
    await savePoint(ctx.tx, { ...next, clientId: site.clientId }, previous !== undefined);
    return {
      result: next,
      audit: {
        objectType: 'site',
        objectId: siteId,
        clientId: site.clientId,
        before: previous ?? null,
        after: next,
      },
    };
  },
});
