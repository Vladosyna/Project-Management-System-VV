// lifecycle.siteCalibration.read — a store's calibrations, the running one first, and whether the DPIA allows one.
import { z } from 'zod';
import { commercialCoverage } from '../../commercial/index.ts';
import { defineQuery } from '../../kernel/index.ts';
import { lifecyclePermissions } from '../permissions.ts';
import { calibrationsOf } from '../repository.ts';

export const siteCalibration = defineQuery({
  name: 'lifecycle.siteCalibration.read',
  permission: lifecyclePermissions.siteCalibration,
  input: z.object({ siteId: z.uuid() }),
  handle: async (ctx, i) => {
    const rows = (await calibrationsOf(ctx.tx, i.siteId)).map((c) => ({
      id: c.id,
      requestedOn: c.requestedOn,
      requestRef: c.requestRef,
      accessFrom: c.accessFrom?.toISOString() ?? null,
      accessUntil: c.accessUntil?.toISOString() ?? null,
      doneOn: c.doneOn,
      result: c.result,
    }));
    return {
      dpiaApproved: Boolean((await commercialCoverage(ctx.tx)).get(i.siteId)?.dpia),
      running: rows.find((r) => r.doneOn === null) ?? null,
      done: rows.filter((r) => r.doneOn !== null),
    };
  },
});
