// forms.openProposals.read — D-56 (2), MI-3: the PM's review list for one store's Market Input request. An AI agent's
// open proposed answers in the form's field order, each with its field (key, labels EN / 中文, type), the proposed value
// next to the current answer (null when there is none yet), the agent, the source message and when. A decided proposal
// is not listed: it stays as history. A person decides with forms.proposal.decide. Queries run read-only.
import { z } from 'zod';
import { defineQuery, NotFound } from '../../kernel/index.ts';
import { formsPermissions } from '../permissions.ts';
import { currentAnswersOf, openProposalsOf, requestWithTemplate } from '../repository.ts';

export const openProposals = defineQuery({
  name: 'forms.openProposals.read',
  permission: formsPermissions.openProposals,
  input: z.object({ requestId: z.uuid() }),
  handle: async (ctx, i) => {
    if (!(await requestWithTemplate(ctx.tx, i.requestId))) throw new NotFound('form_request', i.requestId);
    const current = new Map((await currentAnswersOf(ctx.tx, i.requestId)).map((a) => [a.fieldId, a.value]));
    return (await openProposalsOf(ctx.tx, i.requestId)).map(({ proposal: p, field: f }) => ({
      id: p.id,
      field: f.key,
      labelEn: f.labelEn,
      labelZh: f.labelZh,
      type: f.type,
      value: p.value,
      current: current.get(f.id) ?? null,
      agent: p.agent,
      sourceMessage: p.sourceMessage,
      proposedAt: p.proposedAt.toISOString(),
    }));
  },
});
