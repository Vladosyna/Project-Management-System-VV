// lifecycle.calibrationGaps.read — R3, R10, R11, R50 of every open store, for the hourly alert run (the system only). Each rule
// comes with its episode: R3 and R50 the store, R10 and R11 the calibration row, so a later calibration warns again.
import { z } from 'zod';
import { commercialCoverage } from '../../commercial/index.ts';
import { defineQuery } from '../../kernel/index.ts';
import { lifecyclePermissions } from '../permissions.ts';
import { activeSites, activeStepsOf, everyCalibration } from '../repository.ts';
import { calibrationAlerts, installedDay } from '../rules/calibration.ts';

export const calibrationGaps = defineQuery({
  name: 'lifecycle.calibrationGaps.read',
  permission: lifecyclePermissions.calibrationGaps,
  input: z.object({}),
  handle: async (ctx) => {
    const sites = await activeSites(ctx.tx);
    const steps = await activeStepsOf(
      ctx.tx,
      sites.map((s) => s.id),
    );
    const coverage = await commercialCoverage(ctx.tx);
    const all = await everyCalibration(ctx.tx);
    return sites.map((s) => {
      const mine = all.filter((c) => c.siteId === s.id);
      const running = mine.find((c) => c.doneOn === null && c.archivedAt === null) ?? null;
      return {
        siteId: s.id,
        projectId: s.projectId,
        runningId: running?.id ?? null,
        accessUntil: running?.accessUntil?.toISOString() ?? null,
        /** Done or withdrawn: nothing to warn about any more. */
        endedIds: mine.filter((c) => c !== running).map((c) => c.id),
        ...calibrationAlerts({
          now: ctx.now,
          installedOn: installedDay(steps.filter((x) => x.siteId === s.id)),
          dpiaApproved: Boolean(coverage.get(s.id)?.dpia),
          everDone: mine.some((c) => c.doneOn !== null && c.archivedAt === null),
          running,
        }),
      };
    });
  },
});
