// quotations.proposal.save — P1 (D-43): record or revise a store's proposal — the planned devices (model × count) and
// the proposal reference. The first save is version 1; a revision becomes the next version and archives the previous
// one (never deleted). The quotation draft reads the active version.
import { z } from 'zod';
import { Conflict, defineCommand, NotFound } from '../../kernel/index.ts';
import { quotationsPermissions } from '../permissions.ts';
import { archiveProposal, insertProposal, lockActiveProposal, sitesOf } from '../repository.ts';

const items = z
  .array(z.object({ model: z.string().trim().min(1).max(100), count: z.number().int().min(1).max(1000) }))
  .min(1)
  .max(50)
  .refine((list) => new Set(list.map((d) => d.model)).size === list.length, 'each model once');

export const saveProposal = defineCommand({
  name: 'quotations.proposal.save',
  permission: quotationsPermissions.saveProposal,
  input: z.object({ siteId: z.uuid(), proposalRef: z.string().trim().min(1).max(100), items }),
  describe: (i) => `Save the proposal ${i.proposalRef} of store ${i.siteId}`,
  handle: async (ctx, i) => {
    const store = (await sitesOf(ctx.tx, [i.siteId]))[0];
    if (!store) throw new NotFound('site', i.siteId);
    const current = await lockActiveProposal(ctx.tx, store.id);
    if (current) await archiveProposal(ctx.tx, current.id, ctx.now);
    const row = {
      id: ctx.newId(),
      clientId: store.clientId,
      siteId: store.id,
      version: (current?.version ?? 0) + 1,
      items: i.items,
      proposalRef: i.proposalRef,
      createdBy: ctx.actor.id,
      createdAt: ctx.now,
    };
    if (!(await insertProposal(ctx.tx, row)))
      throw new Conflict('someone else saved a proposal for this store; reload');
    ctx.emit('quotations.proposal.saved', { siteId: store.id, version: row.version }, store.clientId);
    return {
      result: { id: row.id, version: row.version },
      audit: {
        objectType: 'site_proposal',
        objectId: row.id,
        clientId: store.clientId,
        before: current
          ? { version: current.version, proposalRef: current.proposalRef, items: current.items }
          : null,
        after: { version: row.version, proposalRef: row.proposalRef, items: row.items },
      },
    };
  },
});
