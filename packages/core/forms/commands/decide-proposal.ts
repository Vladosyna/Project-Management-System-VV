// forms.proposal.decide — D-56 (2): a person accepts or rejects an AI agent's proposed answer. Accepting writes it as the
// current answer in the same transaction, the same way as forms.answer.save (the old answer superseded and kept, the
// request's status moved), and links the proposal to that answer; a value equal to the current answer links to it. A
// rejection needs a reason. The proposal is locked, and one already decided is refused (Conflict): rejected proposals
// stay as history, the measure of AI quality. A person only.
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound, ValidationFailed } from '../../kernel/index.ts';
import { checkAnswers, writeAnswers } from '../answers.ts';
import { formsPermissions } from '../permissions.ts';
import { decideProposalRow, fieldsOfTemplate, lockProposal, lockRequest } from '../repository.ts';

export const decideProposal = defineCommand({
  name: 'forms.proposal.decide',
  permission: formsPermissions.decideProposal,
  input: z.object({
    proposalId: z.uuid(),
    decision: z.enum(['accepted', 'rejected']),
    reason: z.string().trim().min(1).max(1000).optional(),
  }),
  describe: (i) => `${i.decision === 'accepted' ? 'Accept' : 'Reject'} proposed answer ${i.proposalId}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined) throw new Forbidden('forms.proposal.decide (a person, not an AI agent)');
    if (i.decision === 'rejected' && !i.reason)
      throw new ValidationFailed([{ path: 'reason', message: 'required to reject' }]);
    const p = await lockProposal(ctx.tx, i.proposalId);
    if (!p) throw new NotFound('form_answer_proposal', i.proposalId);
    if (p.decision !== null) throw new Conflict(`the proposal is ${p.decision} already`);
    const request = await lockRequest(ctx.tx, p.requestId);
    if (!request) throw new NotFound('form_request', p.requestId);
    let answerId: string | null = null;
    if (i.decision === 'accepted') {
      const field = (await fieldsOfTemplate(ctx.tx, request.templateId, request.siteId)).find(
        (f) => f.id === p.fieldId,
      );
      const { valid, issues } = checkAnswers(
        await fieldsOfTemplate(ctx.tx, request.templateId, request.siteId),
        [{ field: field?.key ?? '', value: p.value }],
      );
      if (issues.length > 0) throw new ValidationFailed(issues);
      answerId =
        (await writeAnswers(ctx, request, valid, 'agent', `from ${p.sourceMessage}`)).answerIds.get(
          p.fieldId,
        ) ?? null;
    }
    const set = {
      decision: i.decision,
      decidedBy: ctx.actor.id,
      decidedAt: ctx.now,
      rejectReason: i.decision === 'rejected' ? (i.reason ?? null) : null,
      answerId,
    };
    await decideProposalRow(ctx.tx, p.id, set);
    ctx.emit('forms.proposal.decided', { proposalId: p.id, decision: i.decision }, p.clientId);
    return {
      result: { id: p.id, decision: i.decision, answerId },
      audit: {
        objectType: 'form_answer_proposal',
        objectId: p.id,
        clientId: p.clientId,
        before: { decision: null, value: p.value, agent: p.agent, sourceMessage: p.sourceMessage },
        after: set,
      },
    };
  },
});
