// quotations.proposal.read — P1 (D-43): a store's proposal — the active version (devices, reference, sensors counted as
// in the time standard: CBox not counted, D-42) and the earlier, archived versions, newest first.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { quotationsPermissions } from '../permissions.ts';
import { proposalVersions } from '../repository.ts';
import { sensorsOf, type Devices } from '../rules/quotation.ts';

export const siteProposal = defineQuery({
  name: 'quotations.proposal.read',
  permission: quotationsPermissions.siteProposal,
  input: z.object({ siteId: z.uuid() }),
  handle: async (ctx, i) => {
    const versions = (await proposalVersions(ctx.tx, i.siteId)).map((p) => {
      const items = p.items as Devices[];
      return {
        version: p.version,
        proposalRef: p.proposalRef,
        items,
        sensors: sensorsOf(items),
        savedOn: p.createdAt.toISOString().slice(0, 10),
        archived: p.archivedAt !== null,
      };
    });
    return { active: versions.find((v) => !v.archived) ?? null, earlier: versions.filter((v) => v.archived) };
  },
});
