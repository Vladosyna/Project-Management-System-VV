// lifecycle.siteCalibration.read — a store's calibrations, the running one first, and whether the DPIA allows one.
import { z } from 'zod';
import { commercialCoverage } from '../../commercial/index.ts';
import { defineQuery, NotFound } from '../../kernel/index.ts';
import { lifecyclePermissions } from '../permissions.ts';
import { calibrationsOf, calibrationSite } from '../repository.ts';
import { needsApproval } from '../rules/calibration.ts';

export const siteCalibration = defineQuery({
  name: 'lifecycle.siteCalibration.read',
  permission: lifecyclePermissions.siteCalibration,
  input: z.object({ siteId: z.uuid() }),
  handle: async (ctx, i) => {
    const store = await calibrationSite(ctx.tx, i.siteId);
    if (!store) throw new NotFound('site', i.siteId);
    const rows = (await calibrationsOf(ctx.tx, i.siteId)).map((c) => ({
      id: c.id,
      requestedOn: c.requestedOn,
      requestRef: c.requestRef,
      accessFrom: c.accessFrom?.toISOString() ?? null,
      accessUntil: c.accessUntil?.toISOString() ?? null,
      doneOn: c.doneOn,
      result: c.result,
      part: c.part,
      moreToCome: c.moreToCome,
    }));
    return {
      dpiaApproved: Boolean((await commercialCoverage(ctx.tx)).get(i.siteId)?.dpia),
      /** D-98: whether the client approves first, and whether the site is calibrated part by part. */
      approvalNeeded: needsApproval(store),
      byParts: store.standard === 'L',
      running: rows.find((r) => r.doneOn === null && r.part === null) ?? null,
      partsUnderWay: rows.filter((r) => r.doneOn === null && r.part !== null),
      done: rows.filter((r) => r.doneOn !== null),
    };
  },
});
