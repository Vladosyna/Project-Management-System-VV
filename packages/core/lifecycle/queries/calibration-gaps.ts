// lifecycle.calibrationGaps.read — R3, R10, R11, R50, R51, R52 of every open store, for the hourly alert run (the system only). Each rule
// comes with its episode: R3 and R50 the store, R10 and R11 the calibration row, so a later calibration warns again;
// R51 (the directors) and R52 (the engineer) take every calibration of the store, the parts of a large site too (D-98).
import { z } from 'zod';
import { commercialCoverage, directorIds } from '../../commercial/index.ts';
import { defineQuery } from '../../kernel/index.ts';
import { lifecyclePermissions } from '../permissions.ts';
import { activeSites, activeStepsOf, approvingClientIds, everyCalibration } from '../repository.ts';
import { calibrationAlerts, calibrationState, installedDay, needsApproval } from '../rules/calibration.ts';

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
    const approving = await approvingClientIds(ctx.tx);
    const stores = sites.map((s) => {
      const mine = all.filter((c) => c.siteId === s.id);
      const running = mine.find((c) => c.doneOn === null && c.archivedAt === null) ?? null;
      const dpiaApproved = Boolean(coverage.get(s.id)?.dpia);
      const approval = needsApproval({ clientApproves: approving.has(s.clientId), standard: s.standard });
      return {
        siteId: s.id,
        projectId: s.projectId,
        runningId: running?.id ?? null,
        calibrated: mine.some((c) => c.doneOn !== null && c.archivedAt === null),
        accessUntil: running?.accessUntil?.toISOString() ?? null,
        /** Done or withdrawn: nothing to warn about any more. */
        endedIds: mine.filter((c) => c !== running).map((c) => c.id),
        ...calibrationAlerts({
          now: ctx.now,
          installedOn: installedDay(steps.filter((x) => x.siteId === s.id)),
          dpiaApproved,
          everDone: mine.some((c) => c.doneOn !== null && c.archivedAt === null),
          running,
        }),
        engineerId: s.engineerId,
        calibrations: mine.map((c) => ({
          id: c.id,
          part: c.part,
          accessFrom: c.accessFrom?.toISOString() ?? null,
          accessUntil: c.accessUntil?.toISOString() ?? null,
          /** Null: done or withdrawn. */
          state:
            c.doneOn === null && c.archivedAt === null
              ? calibrationState({ now: ctx.now, dpiaApproved, approval, running: c })
              : null,
        })),
      };
    });
    return { directors: await directorIds(ctx.tx), stores };
  },
});
