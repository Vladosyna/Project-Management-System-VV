// installers.partnerJobs.read — PC AC1: what an installer sees after signing in: its own jobs with the store, the statement of
// work it was sent and the date. The database picks the rows and the fields (app.partner_jobs, 0080): never another
// company's job, nor a client, a price or an internal note.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { installersPermissions } from '../permissions.ts';
import { ownJobs } from '../repository.ts';

export const partnerJobs = defineQuery({
  name: 'installers.partnerJobs.read',
  permission: installersPermissions.partnerJobs,
  input: z.object({}),
  handle: async (ctx) => ({ jobs: await ownJobs(ctx.tx) }),
});
