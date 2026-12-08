// work.proposal.list — D-58: the open proposals of one store, or of every store (My desk), newest first, with their source.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { workPermissions } from '../permissions.ts';
import { listOpenProposals } from '../repository.ts';

export const openAiProposals = defineQuery({
  name: 'work.proposal.list',
  permission: workPermissions.openProposals,
  input: z.object({ siteId: z.uuid().optional() }),
  handle: async (ctx, i) => listOpenProposals(ctx.tx, i.siteId),
});
