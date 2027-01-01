// PC AC2 (D-50): the crew of a job, the newest list only: for the installer of its own job, for staff of a store. Personal data:
// never offered to an AI agent.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { installersPermissions } from '../permissions.ts';
import { isComing, jobsOfSite, latestCrewOfJob, type CrewRow } from '../repository.ts';

const view = (crew: CrewRow | undefined) =>
  crew
    ? {
        id: crew.id,
        members: crew.members,
        state: crew.outcome ?? ('waiting' as const),
        reason: crew.settledReason,
      }
    : null;

export const partnerCrew = defineQuery({
  name: 'installers.partnerCrew.read',
  permission: installersPermissions.partnerCrew,
  input: z.object({ jobId: z.uuid() }),
  handle: async (ctx, { jobId }) => ({ crew: view(await latestCrewOfJob(ctx.tx, jobId)) }),
});

export const siteCrews = defineQuery({
  name: 'installers.siteCrews.read',
  permission: installersPermissions.siteCrews,
  input: z.object({ siteId: z.uuid() }),
  handle: async (ctx, { siteId }) => {
    const crews = [];
    /** Jobs still to come: the PM may write their crew down. */
    const coming = [];
    for (const { job, installer } of (await jobsOfSite(ctx.tx, siteId)).jobs) {
      const crew = view(await latestCrewOfJob(ctx.tx, job.id));
      if (isComing(job.status)) coming.push({ jobId: job.id, installer, scheduledOn: job.scheduledOn });
      if (crew) crews.push({ jobId: job.id, installer, scheduledOn: job.scheduledOn, ...crew });
    }
    return { crews, coming };
  },
});
