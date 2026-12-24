// work.proposal.create — D-58 (trust level 1): a record proposed for a person to accept, on a store. The input is checked
// against the target command now, so a person only ever sees proposals that can be accepted. An AI agent names its
// source; the same source proposing the same thing for the same store twice is one proposal. What OCS already records is
// not stored (D-69 (4)): the audit keeps the attempt, its source and the record it repeats.
import { createHash } from 'node:crypto';
import { z } from 'zod';
import {
  defineCommand,
  Forbidden,
  NotFound,
  ValidationFailed,
  type CommandOutcome,
} from '../../kernel/index.ts';
import { alreadyRecorded, type RecordedAs } from '../already-recorded.ts';
import { checkConfirmation, recordToConfirm } from '../confirm-targets.ts';
import { workPermissions } from '../permissions.ts';
import {
  CENTRAL_AGENT_TARGETS,
  PROPOSAL_TARGETS,
  proposalTargets,
  WITHOUT_STORE,
} from '../proposal-targets.ts';
import { rehearse } from '../rehearse-proposal.ts';
import { findOpenProposalByKey, insertProposal, siteClient } from '../repository.ts';

/** Same JSON whatever the key order, so the dedupe key does not depend on how the agent wrote it. */
const stable = (v: unknown): string =>
  Array.isArray(v)
    ? `[${v.map(stable).join(',')}]`
    : v && typeof v === 'object'
      ? `{${Object.keys(v)
          .sort()
          .map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`)
          .join(',')}}`
      : JSON.stringify(v);

export const createAiProposal = defineCommand({
  name: 'work.proposal.create',
  permission: workPermissions.createProposal,
  input: z.object({
    /** The store it is about. Left out only for what is about no single store, such as a list of device codes. */
    siteId: z.uuid().optional(),
    targetCommand: z.enum(PROPOSAL_TARGETS),
    input: z.record(z.string(), z.unknown()),
    source: z.object({
      kind: z.enum(['mail', 'whatsapp', 'dingtalk', 'minutes', 'kb_file', 'chat', 'form']),
      ref: z.string().trim().min(1).max(500),
      label: z.string().trim().min(1).max(200).optional(),
    }),
  }),
  describe: (i) => `Propose ${i.targetCommand} ${i.siteId ? `on store ${i.siteId} ` : ''}(${i.source.kind})`,
  handle: async (
    ctx,
    i,
  ): Promise<
    CommandOutcome<{ proposalId: string | null; duplicate: boolean; alreadyRecorded: RecordedAs | null }>
  > => {
    const { siteId } = i;
    if (ctx.actor.roles.includes('ai_agent') && !CENTRAL_AGENT_TARGETS.has(i.targetCommand))
      throw new Forbidden(`${i.targetCommand} (not for the central AI agent, D-88)`);
    if ((siteId === undefined) !== WITHOUT_STORE.has(i.targetCommand))
      throw new ValidationFailed([
        {
          path: 'siteId',
          message:
            siteId === undefined ? 'name the store it is about' : 'leave out: this is about no single store',
        },
      ]);
    const parsed = proposalTargets[i.targetCommand].input.safeParse(i.input);
    if (!parsed.success) {
      throw new ValidationFailed(
        parsed.error.issues.map((x) => ({ path: ['input', ...x.path].join('.'), message: x.message })),
      );
    }
    // The person sees the store of the proposal: the command inside it may not name another one.
    if (i.input.siteId !== undefined && i.input.siteId !== i.siteId)
      throw new ValidationFailed([{ path: 'input.siteId', message: 'must be the store of the proposal' }]);
    const toConfirm = await recordToConfirm(ctx.tx, i.targetCommand, i.input);
    const clientId =
      (siteId === undefined
        ? (toConfirm ?? (parsed.data as { clientId?: string })).clientId
        : await siteClient(ctx.tx, siteId)) ?? null;
    if (siteId !== undefined && !clientId) throw new NotFound('site', siteId);
    const recorded = await alreadyRecorded(ctx.tx, siteId, i.targetCommand, i.input, parsed.data);
    if (!recorded) await rehearse(ctx, siteId, i.targetCommand, parsed.data);
    checkConfirmation(toConfirm, siteId, i.source.ref);
    if (recorded) {
      return {
        result: { proposalId: null, duplicate: false, alreadyRecorded: recorded },
        audit: {
          objectType: recorded.type,
          objectId: recorded.id,
          clientId,
          before: null,
          after: { alreadyRecorded: true, targetCommand: i.targetCommand, source: i.source },
        },
      };
    }
    const digest = createHash('sha256').update(stable(i.input)).digest('hex').slice(0, 32);
    const dedupeKey = `${i.source.ref}|${i.targetCommand}|${siteId ?? 'none'}|${digest}`;
    const existing = await findOpenProposalByKey(ctx.tx, dedupeKey);
    const id = existing?.id ?? ctx.newId();
    if (!existing) {
      await insertProposal(ctx.tx, {
        id,
        clientId,
        siteId: siteId ?? null,
        targetCommand: i.targetCommand,
        input: i.input,
        sourceKind: i.source.kind,
        sourceRef: i.source.ref,
        sourceLabel: i.source.label ?? null,
        dedupeKey,
        agent: ctx.actor.via ?? 'person',
        proposedBy: ctx.actor.id,
        proposedAt: ctx.now,
      });
      ctx.emit('work.proposal.created', { proposalId: id, siteId: siteId ?? null }, clientId);
    }
    return {
      result: { proposalId: id, duplicate: existing !== undefined, alreadyRecorded: null },
      audit: {
        objectType: 'ai_proposal',
        objectId: id,
        clientId,
        before: null,
        after: existing ? { duplicate: true } : { targetCommand: i.targetCommand, source: i.source },
      },
    };
  },
});
