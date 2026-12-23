// installers.partnerPoints.read — PC (D-83): the points of one own job for the installer: number, model, place and what became
// of the last reading there. Never the client, nor who in the office settled it.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { installersPermissions } from '../permissions.ts';
import { ownPoints, readingsOfJob } from '../repository.ts';

export const partnerPoints = defineQuery({
  name: 'installers.partnerPoints.read',
  permission: installersPermissions.partnerPoints,
  input: z.object({ jobId: z.uuid() }),
  handle: async (ctx, { jobId }) => {
    const readings = await readingsOfJob(ctx.tx, jobId);
    return {
      points: (await ownPoints(ctx.tx, jobId)).map(({ id, pointNo, model, location, zone }) => {
        const last = readings.find((r) => r.pointId === id);
        const reading = last && {
          code: last.code,
          state: last.outcome ?? ('waiting' as const),
          reason: last.settledReason,
        };
        return { id, pointNo, model, location, zone, reading: reading ?? null };
      }),
    };
  },
});
