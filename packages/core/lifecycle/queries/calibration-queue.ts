// lifecycle.calibrationQueue.read — the stores waiting for their calibration (Vlad, 25 Dec): installed and never calibrated,
// or with a calibration under way, and what each waits for. Without an approved DPIA nothing is calibrated (D-34 C2).
import { z } from 'zod';
import { commercialCoverage } from '../../commercial/index.ts';
import { defineQuery } from '../../kernel/index.ts';
import { lifecyclePermissions } from '../permissions.ts';
import { activeSites, activeStepsOf, everyCalibration } from '../repository.ts';
import { calibrationState, installedDay } from '../rules/calibration.ts';

export const calibrationQueue = defineQuery({
  name: 'lifecycle.calibrationQueue.read',
  permission: lifecyclePermissions.calibrationQueue,
  input: z.object({}),
  handle: async (ctx) => {
    const sites = (await activeSites(ctx.tx)).filter((s) => s.status === 'open');
    const steps = await activeStepsOf(
      ctx.tx,
      sites.map((s) => s.id),
    );
    const coverage = await commercialCoverage(ctx.tx);
    const all = (await everyCalibration(ctx.tx)).filter((c) => c.archivedAt === null);
    return sites.flatMap((s) => {
      const mine = all.filter((c) => c.siteId === s.id);
      const running = mine.find((c) => c.doneOn === null) ?? null;
      const installedOn = installedDay(steps.filter((x) => x.siteId === s.id));
      if (!running && (installedOn === null || mine.length > 0)) return [];
      const dpiaOn = coverage.get(s.id)?.dpia ?? null;
      return [
        {
          siteId: s.id,
          projectId: s.projectId,
          name: s.name,
          countryCode: s.countryCode,
          installedOn,
          dpiaOn,
          requestedOn: running?.requestedOn ?? null,
          accessFrom: running?.accessFrom?.toISOString() ?? null,
          accessUntil: running?.accessUntil?.toISOString() ?? null,
          state: calibrationState({ now: ctx.now, dpiaApproved: dpiaOn !== null, running }),
        },
      ];
    });
  },
});
