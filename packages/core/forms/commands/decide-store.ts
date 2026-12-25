// forms.storeProposal.decide — MI-5 (D-37 decision 1): a PM or director creates the store a market proposed, giving what
// the market cannot (city code, standard L or S, SOP-DEL-02 §2.1 and §3), or refuses it with a reason the market reads
// on its page. The forms the person ticks are opened with the store, so the market can fill them in at once. OCS sends
// nothing (rule 4). A person only.
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound, type CommandOutcome } from '../../kernel/index.ts';
import { addSite, refusePartnerName } from '../../org/index.ts';
import { openForm } from '../open-form.ts';
import { formsPermissions } from '../permissions.ts';
import { activeStoresIn, decideStoreProposal, lockStoreProposal } from '../repository.ts';
import { sameStore } from '../same-store.ts';

interface Decided {
  readonly status: 'accepted' | 'rejected';
  readonly siteId: string | null;
  readonly projectId: string | null;
}

export const decideStore = defineCommand({
  name: 'forms.storeProposal.decide',
  permission: formsPermissions.decideStore,
  input: z
    .object({
      proposalId: z.uuid(),
      decision: z.enum(['accept', 'reject']),
      /** With "accept": what the market cannot know. */
      cityCode: z.string().trim().toUpperCase().optional(),
      standard: z.enum(['L', 'S']).optional(),
      /** With "accept": corrections of what the market wrote. */
      name: z.string().trim().min(1).max(200).optional(),
      cityName: z.string().trim().min(1).max(100).optional(),
      /** With "accept": the forms to open for the store (forms.storeProposals.read offers those of its market). */
      templateIds: z.array(z.uuid()).max(10).optional(),
      /** With "reject": why; the market reads it. */
      reason: z.string().trim().min(1).max(1000).optional(),
    })
    .refine((i) => i.decision !== 'accept' || (i.cityCode !== undefined && i.standard !== undefined), {
      path: ['cityCode'],
      message: 'give the city code and the standard',
    })
    .refine((i) => i.decision !== 'reject' || i.reason !== undefined, {
      path: ['reason'],
      message: 'give a reason',
    }),
  describe: (i) =>
    `${i.decision === 'accept' ? 'Create' : 'Refuse'} the store of market proposal ${i.proposalId}`,
  handle: async (ctx, i): Promise<CommandOutcome<Decided>> => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden('forms.storeProposal.decide (a person, not an AI agent)');
    const p = await lockStoreProposal(ctx.tx, i.proposalId);
    if (!p) throw new NotFound('market_store_proposal', i.proposalId);
    if (p.status !== 'open') throw new Conflict('this proposal was already decided');
    const decided = { decidedBy: ctx.actor.id, decidedAt: ctx.now };
    const audit = {
      objectType: 'market_store_proposal',
      objectId: p.id,
      clientId: p.clientId,
      before: { status: p.status },
    };
    if (i.decision === 'reject') {
      await refusePartnerName(ctx.tx, i.reason);
      await decideStoreProposal(ctx.tx, p.id, {
        ...decided,
        status: 'rejected',
        rejectReason: i.reason ?? '',
      });
      ctx.emit('forms.marketStore.decided', { proposalId: p.id, status: 'rejected' }, p.clientId);
      return {
        result: { status: 'rejected', siteId: null, projectId: null },
        audit: { ...audit, after: { status: 'rejected', reason: i.reason } },
      };
    }
    const store = { name: i.name ?? p.name, cityName: i.cityName ?? p.cityName };
    const twin = (await activeStoresIn(ctx.tx, p.clientId, p.countryCode)).find((s) =>
      sameStore(s, { name: store.name, city: store.cityName }),
    );
    if (twin) throw new Conflict(`this store exists already: ${twin.projectId}`);
    const site = await addSite(ctx, {
      ...store,
      clientId: p.clientId,
      countryCode: p.countryCode,
      cityCode: i.cityCode ?? '',
      standard: i.standard ?? 'L',
    });
    const forms: string[] = [];
    for (const templateId of i.templateIds ?? [])
      forms.push((await openForm(ctx, { siteId: site.id, templateId })).id);
    await decideStoreProposal(ctx.tx, p.id, { ...decided, status: 'accepted', siteId: site.id });
    ctx.emit('forms.marketStore.decided', { proposalId: p.id, status: 'accepted' }, p.clientId);
    return {
      result: { status: 'accepted', siteId: site.id, projectId: site.projectId },
      audit: { ...audit, after: { status: 'accepted', site, forms } },
    };
  },
});
