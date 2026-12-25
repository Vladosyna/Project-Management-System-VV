// lifecycle.programmeTracker.read — E11 AC3 (D-34 C5): the programme tracker that replaces the hand-kept Excel
// tracker — stores, dates, status and gates, one row per active project the actor may see (RLS), filtered by client,
// programme or country. Read in a fixed number of queries whatever the number of projects; each row is read exactly like the
// Lifecycle tab (lifecycleView).
import { z } from 'zod';
import { linkedCameras } from '../../devices/index.ts';
import { defineQuery } from '../../kernel/index.ts';
import { lifecyclePermissions } from '../permissions.ts';
import { activeSites, activeStepsOf, activeTemplates, pickTemplate } from '../repository.ts';
import { gateCoverage, lifecycleView } from './lifecycle-view.ts';
import { commercialCoverage } from '../../commercial/index.ts';
import { datesInDoubt } from '../store-facts.ts';

export const programmeTracker = defineQuery({
  name: 'lifecycle.programmeTracker.read',
  permission: lifecyclePermissions.programmeTracker,
  input: z.object({
    clientId: z.uuid().optional(),
    programmeId: z.uuid().optional(),
    /** ISO 3166 alpha-2, as on the site (D-18). */
    countryCode: z
      .string()
      .regex(/^[A-Z]{2}$/)
      .optional(),
  }),
  handle: async (ctx, i) => {
    const sites = await activeSites(ctx.tx, i);
    const steps = await activeStepsOf(
      ctx.tx,
      sites.map((s) => s.id),
    );
    const templates = await activeTemplates(ctx.tx);
    const coverage = await commercialCoverage(ctx.tx);
    const cameras = await linkedCameras(
      ctx.tx,
      sites.map((s) => s.id),
    );
    const inDoubt = await datesInDoubt(ctx.tx, sites);
    return sites.map((s) => {
      const mine = steps.filter((st) => st.siteId === s.id);
      const view = lifecycleView({
        steps: mine,
        gates: pickTemplate(templates, s)?.gates ?? [],
        plannedInstallationDate: s.plannedInstallationDate,
        countryCode: s.countryCode,
        now: ctx.now,
        cameras: cameras.get(s.id),
        covered: gateCoverage(coverage.get(s.id)),
      });
      return {
        siteId: s.id,
        projectId: s.projectId,
        name: s.name,
        clientId: s.clientId,
        programmeId: s.programmeId,
        countryCode: s.countryCode,
        cityName: s.cityName,
        standard: s.standard,
        /** The date each base step was recorded (SOP-DEL-04 §1), for the key-date columns. */
        stepDates: Object.fromEntries(mine.map((st) => [st.step, st.doneOn])),
        ...view,
        // D-69 (3): on hold or closed; nothing is at risk while nobody works on the store.
        status: s.status,
        /** R49 (D-85): a source states another installation date and nobody settled it, or the plan is not changed yet. */
        dateToConfirm: inDoubt.has(s.id),
        camerasToRecord: s.status === 'open' ? view.camerasToRecord : 0,
        readinessAtRisk: s.status === 'open' && view.readinessAtRisk,
      };
    });
  },
});
