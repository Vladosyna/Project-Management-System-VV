// installers.siteSheet.read — E12 AC2: the site page that goes with the Standard Installation SOW (VV-SOW-INST), from
// what OCS already holds. It leaves the company, so it carries no price, no installer name (rule 5) and no contact person
// (rule 7). OCS sends nothing: a person prints and sends it (rule 4).
import { z } from 'zod';
import { firewallOf } from '../../devices/index.ts';
import { installerFacts } from '../../forms/index.ts';
import { defineQuery, NotFound } from '../../kernel/index.ts';
import { plannedLines } from '../../quotations/index.ts';
import { installersPermissions } from '../permissions.ts';
import { jobsOfSite, storeForPage } from '../repository.ts';

/** A job that still brings an installer to the store. */
const OPEN = ['planned', 'quoting', 'approved', 'scheduled', 'attended_not_ready'];

export const siteSheet = defineQuery({
  name: 'installers.siteSheet.read',
  permission: installersPermissions.siteSheet,
  input: z.object({ siteId: z.uuid() }),
  handle: async (ctx, i) => {
    const store = await storeForPage(ctx.tx, i.siteId);
    if (!store) throw new NotFound('site', i.siteId);
    const { facts, readiness } = await installerFacts(ctx.tx, store);
    const { jobs } = await jobsOfSite(ctx.tx, store.id);
    return {
      clientId: store.clientId,
      projectId: store.projectId,
      storeName: store.name,
      cityName: store.cityName,
      countryCode: store.countryCode,
      plannedInstallationDate: store.plannedInstallationDate,
      jobs: jobs
        .filter(({ job }) => OPEN.includes(job.status))
        .map(({ job }) => ({
          scope: job.scope,
          sensorCount: job.sensorCount,
          sowVersion: job.sowVersion,
          scheduledOn: job.scheduledOn,
        })),
      devices: await plannedLines(ctx.tx, store.id),
      facts,
      readiness,
      /** What the store's firewall must open (I10, D-87); null: nobody said which list this client uses here. */
      firewall: await firewallOf(ctx.tx, store),
      /** What the page still lacks, so the person sees it before sending. */
      missing: facts.filter((f) => f.answer === null).map((f) => f.label),
    };
  },
});
