// work.proposal.decide — D-58: a person accepts, edits then accepts, or rejects an open proposal. Accepting runs the
// target command in this transaction AS THE PERSON: their permission for that command, its schema and rules, its events.
// The audit records the decision with the record it created. Nothing is deleted; a decided proposal stays as history.
import { z } from 'zod';
import {
  Conflict,
  defineCommand,
  Forbidden,
  grantOf,
  NotFound,
  ValidationFailed,
  type CommandOutcome,
} from '../../kernel/index.ts';
import { workPermissions } from '../permissions.ts';
import { isProposalTarget, proposalTargets } from '../proposal-targets.ts';
import { lockProposal, markProposal } from '../repository.ts';

export const decideAiProposal = defineCommand({
  name: 'work.proposal.decide',
  permission: workPermissions.decideProposal,
  input: z
    .object({
      proposalId: z.uuid(),
      decision: z.enum(['accept', 'edit', 'reject']),
      /** With "edit": the corrected input for the target command. */
      input: z.record(z.string(), z.unknown()).optional(),
      /** With "reject": why. */
      reason: z.string().trim().min(1).max(1000).optional(),
    })
    .refine((i) => i.decision !== 'edit' || i.input !== undefined, {
      path: ['input'],
      message: 'edit needs an input',
    })
    .refine((i) => i.decision !== 'reject' || i.reason !== undefined, {
      path: ['reason'],
      message: 'give a reason',
    }),
  describe: (i) => `${i.decision} proposal ${i.proposalId}`,
  handle: async (
    ctx,
    i,
  ): Promise<CommandOutcome<{ status: 'accepted' | 'edited' | 'rejected'; resultId: string | null }>> => {
    if (ctx.actor.via !== undefined) throw new Forbidden(workPermissions.decideProposal);
    const p = await lockProposal(ctx.tx, i.proposalId);
    if (!p) throw new NotFound('ai_proposal', i.proposalId);
    if (p.status !== 'open') throw new Conflict('This proposal was already decided');
    const audit = {
      objectType: 'ai_proposal',
      objectId: p.id,
      clientId: p.clientId,
      before: { status: 'open' },
    };

    if (i.decision === 'reject') {
      await markProposal(ctx.tx, p.id, {
        status: 'rejected',
        decidedBy: ctx.actor.id,
        decidedAt: ctx.now,
        rejectReason: i.reason ?? '',
      });
      return {
        result: { status: 'rejected', resultId: null },
        audit: { ...audit, after: { status: 'rejected', reason: i.reason } },
      };
    }

    if (!isProposalTarget(p.targetCommand))
      throw new Conflict('OCS no longer takes this kind of proposal; reject it');
    const target = proposalTargets[p.targetCommand];
    // Staff only (this command's permission); the person must also hold the target command's own permission.
    const allowed = grantOf(target.permission)?.roles ?? [];
    if (!ctx.actor.roles.some((r) => allowed.includes(r))) throw new Forbidden(target.permission);
    const parsed = target.input.safeParse(i.decision === 'edit' ? i.input : p.input);
    if (!parsed.success) {
      throw new ValidationFailed(
        parsed.error.issues.map((x) => ({ path: ['input', ...x.path].join('.'), message: x.message })),
      );
    }
    // The target's own handler, in this transaction, as this person.
    const outcome = await (target.handle as (c: typeof ctx, d: unknown) => ReturnType<typeof target.handle>)(
      ctx,
      parsed.data,
    );
    // Only a system run may skip its audit (kernel); a person's accepted proposal always leaves a record.
    if (outcome.audit === null) throw new Error(`${p.targetCommand}: a proposal must produce a record`);
    // A whole list (device codes) is no single record: the proposal then stands for its result.
    const resultId = z.uuid().safeParse(outcome.audit.objectId).success ? outcome.audit.objectId : p.id;
    const status = i.decision === 'edit' ? ('edited' as const) : ('accepted' as const);
    await markProposal(ctx.tx, p.id, {
      status,
      decidedBy: ctx.actor.id,
      decidedAt: ctx.now,
      resultId,
    });
    return {
      result: { status, resultId },
      audit: {
        ...audit,
        after: {
          status,
          target: p.targetCommand,
          description: target.describe(parsed.data as never),
          record: { type: outcome.audit.objectType, id: outcome.audit.objectId, after: outcome.audit.after },
        },
      },
    };
  },
});
