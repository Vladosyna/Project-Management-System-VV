// work.proposal.list — D-58: the open proposals of one store, or of every store, newest first, with their source. With
// state "decided": those decided in the last seven days, by whom and why (D-69, the Decided tab).
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { stillWaiting } from '../confirm-targets.ts';
import { workPermissions } from '../permissions.ts';
import { listProposals } from '../repository.ts';

const WEEK_MS = 7 * 86_400_000;

export const openAiProposals = defineQuery({
  name: 'work.proposal.list',
  permission: workPermissions.openProposals,
  input: z.object({ siteId: z.uuid().optional(), state: z.enum(['open', 'decided']).optional() }),
  handle: async (ctx, i) => {
    if (i.state === 'decided')
      return listProposals(ctx.tx, {
        siteId: i.siteId,
        decidedSince: new Date(ctx.now.getTime() - WEEK_MS),
      });
    return stillWaiting(ctx.tx, await listProposals(ctx.tx, { siteId: i.siteId }));
  },
});
