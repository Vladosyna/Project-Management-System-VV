// lifecycle.calibrationQueue.read — the stores waiting for their calibration (Vlad, 25 Dec): installed and never calibrated,
// or with a calibration under way, and what each waits for. Also a store the device platform calls pending opening whose
// cameras are up (R58, 2 Jan). Without an approved DPIA nothing is calibrated (D-34 C2).
import { z } from 'zod';
import { commercialCoverage } from '../../commercial/index.ts';
import { sitesWithCamerasUp } from '../../devices/index.ts';
import { defineQuery } from '../../kernel/index.ts';
import { lifecyclePermissions } from '../permissions.ts';
import { activeSites, activeStepsOf, approvingClientIds, everyCalibration } from '../repository.ts';
import { calibrationState, installedDay, isCalibrated, needsApproval } from '../rules/calibration.ts';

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
    const approving = await approvingClientIds(ctx.tx);
    const pending = sites.filter((s) => s.platformStatus === 'pending').map((s) => s.id);
    const opening = await sitesWithCamerasUp(ctx.tx, pending);
    return sites.flatMap((s) => {
      const mine = all.filter((c) => c.siteId === s.id);
      const underWay = mine.filter((c) => c.doneOn === null);
      const running = underWay.find((c) => c.part === null) ?? underWay[0] ?? null;
      const done = mine.filter((c) => c.doneOn !== null);
      const approval = needsApproval({
        clientApproves: approving.has(s.clientId),
        standard: s.standard,
      });
      const installedOn = installedDay(steps.filter((x) => x.siteId === s.id));
      if (!running && (isCalibrated(done) || (installedOn === null && !opening.has(s.id)))) return [];
      const dpiaOn = coverage.get(s.id)?.dpia ?? null;
      return [
        {
          siteId: s.id,
          projectId: s.projectId,
          name: s.name,
          countryCode: s.countryCode,
          installedOn,
          /** R58: not open yet on the platform, its cameras are up. */
          openingSoon: opening.has(s.id),
          dpiaOn,
          requestedOn: running?.requestedOn ?? null,
          accessFrom: running?.accessFrom?.toISOString() ?? null,
          accessUntil: running?.accessUntil?.toISOString() ?? null,
          /** D-98: a large site goes part by part. */
          standard: s.standard,
          partsUnderWay: underWay.flatMap((c) => c.part ?? []),
          partsDone: done.filter((c) => c.part !== null).length,
          state: calibrationState({ now: ctx.now, dpiaApproved: dpiaOn !== null, approval, running }),
        },
      ];
    });
  },
});
