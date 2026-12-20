// quotations.proposal.save — P1 (D-43), D-60: record or revise a store's installation plan — catalogue lines (sensors,
// edge devices, mounting, accessories × count) and the proposal reference. Any PM may build it (D-60: the PM doing the
// technical part); each version records who saved it. The first save is version 1; a revision becomes the next version and archives the previous
// one (never deleted). The quotation draft reads the active version.
import { z } from 'zod';
import { Conflict, defineCommand, NotFound, RuleViolation } from '../../kernel/index.ts';
import { quotationsPermissions } from '../permissions.ts';
import { CATALOGUE_CODES } from '../rules/catalogue.config.ts';
import { cataloguePlanLine, proposedSensorModels, quotedDevices } from '../rules/plan.ts';
import { sensorsOf } from '../rules/quotation.ts';
import {
  archiveProposal,
  insertProposal,
  lockActiveProposal,
  lockProposalStore,
  moveProposalPoints,
  proposalPoints,
} from '../repository.ts';

const items = z
  .array(cataloguePlanLine)
  .min(1)
  .max(CATALOGUE_CODES.length)
  .refine((list) => new Set(list.map((d) => d.code)).size === list.length, 'each item once')
  .refine((list) => sensorsOf(quotedDevices(list)) > 0, 'at least one sensor');

export class ProposalPointsExceeded extends RuleViolation {
  readonly pointNos: readonly number[];
  constructor(pointNos: readonly number[]) {
    super('D-67', `Proposal would remove installation points #${pointNos.join(', #')}`);
    this.pointNos = pointNos;
  }
}

export const saveProposal = defineCommand({
  name: 'quotations.proposal.save',
  permission: quotationsPermissions.saveProposal,
  input: z.object({ siteId: z.uuid(), proposalRef: z.string().trim().min(1).max(100), items }),
  describe: (i) => `Save the proposal ${i.proposalRef} of store ${i.siteId}`,
  handle: async (ctx, i) => {
    const store = await lockProposalStore(ctx.tx, i.siteId);
    if (!store) throw new NotFound('site', i.siteId);
    const current = await lockActiveProposal(ctx.tx, store.id);
    if (current) {
      const remaining = proposedSensorModels(i.items);
      const excess = (await proposalPoints(ctx.tx, current.id)).filter(({ model }) => {
        const quantity = remaining.get(model) ?? 0;
        remaining.set(model, quantity - 1);
        return quantity <= 0;
      });
      if (excess.length) throw new ProposalPointsExceeded(excess.map(({ pointNo }) => pointNo));
      await archiveProposal(ctx.tx, current.id, ctx.now);
    }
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
    if (current) await moveProposalPoints(ctx.tx, current.id, row.id, ctx.newId());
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
