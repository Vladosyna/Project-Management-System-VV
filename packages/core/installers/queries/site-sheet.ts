// installers.siteSheet.read — E12 AC2: the site page that goes with the Standard Installation SOW (VV-SOW-INST), from
// what OCS already holds. It leaves the company, so it carries no price, no installer name (rule 5) and no contact person
// (rule 7). OCS sends nothing: a person prints and sends it (rule 4).
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { firewallOf } from '../../devices/index.ts';
import { defineQuery, NotFound } from '../../kernel/index.ts';
import { installersPermissions } from '../permissions.ts';
import { jobsOfSite, shownStorePage, storeForPage } from '../repository.ts';
import { storePageContent } from '../store-page.ts';

/** A job that still brings an installer to the store. */
const OPEN = ['planned', 'quoting', 'approved', 'scheduled', 'attended_not_ready'];

export const siteSheet = defineQuery({
  name: 'installers.siteSheet.read',
  permission: installersPermissions.siteSheet,
  input: z.object({ siteId: z.uuid() }),
  handle: async (ctx, i) => {
    const store = await storeForPage(ctx.tx, i.siteId);
    if (!store) throw new NotFound('site', i.siteId);
    const content = await storePageContent(ctx.tx, store);
    const shown = await shownStorePage(ctx.tx, store.id);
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
      ...content,
      /** What the store's firewall must open (I10, D-87); null: nobody said which list this client uses here. */
      firewall: await firewallOf(ctx.tx, store),
      /** What the page still lacks, so the person sees it before sending. */
      missing: content.facts.filter((f) => f.answer === null).map((f) => f.label),
      /** The copy the installer sees in its cabinet: since when, and whether the page says something else by now. */
      shown: shown ? { at: shown.at, changed: !isDeepStrictEqual(shown.content, content) } : null,
    };
  },
});
