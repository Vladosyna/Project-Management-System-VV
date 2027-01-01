// installers.partnerStore.read — PC AC1, E12 AC2: the site page of the store of one own job, as a PM showed it, with the
// firewall lines as they are now: the same the store's market sees (D-87). Null while nobody showed it.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { installersPermissions } from '../permissions.ts';
import { ownFirewall, ownStorePage } from '../repository.ts';

export const partnerStore = defineQuery({
  name: 'installers.partnerStore.read',
  permission: installersPermissions.partnerStore,
  input: z.object({ jobId: z.uuid() }),
  handle: async (ctx, { jobId }) => {
    const page = await ownStorePage(ctx.tx, jobId);
    return { page: page ? { ...page, firewall: await ownFirewall(ctx.tx, jobId) } : null };
  },
});
