// quotations.proposal.read — P1 (D-43), D-60: a store's installation plan — the active version (catalogue lines,
// reference, sensors counted as in the time standard: CBox and accessories not counted, D-42) and the earlier, archived
// versions, newest first. Each version names who saved it and what changed from the version before (D-60).
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { quotationsPermissions } from '../permissions.ts';
import { proposalVersions } from '../repository.ts';
import { catalogue } from '../rules/catalogue.config.ts';
import { planChanges, quotedDevices, type PlanLine } from '../rules/plan.ts';
import { sensorsOf } from '../rules/quotation.ts';

export const siteProposal = defineQuery({
  name: 'quotations.proposal.read',
  permission: quotationsPermissions.siteProposal,
  input: z.object({ siteId: z.uuid() }),
  handle: async (ctx, i) => {
    // Newest first: the version before each one is the next row.
    const rows = await proposalVersions(ctx.tx, i.siteId);
    const versions = rows.map((p, n) => {
      const items = p.items as PlanLine[];
      const previous = rows[n + 1]?.items as PlanLine[] | undefined;
      return {
        version: p.version,
        proposalRef: p.proposalRef,
        items,
        sensors: sensorsOf(quotedDevices(items)),
        savedOn: p.createdAt.toISOString().slice(0, 10),
        savedBy: p.createdBy,
        changes: previous ? planChanges(previous, items) : [],
        archived: p.archivedAt !== null,
      };
    });
    return {
      active: versions.find((v) => !v.archived) ?? null,
      earlier: versions.filter((v) => v.archived),
      // The items a plan may hold (D-60), for the plan table.
      catalogue: catalogue.map((c) => ({ code: c.code, kind: c.kind, model: 'model' in c ? c.model : null })),
    };
  },
});
