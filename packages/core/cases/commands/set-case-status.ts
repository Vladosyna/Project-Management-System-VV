// cases.caseStatus.set — case-rules "States": New → Triaged → In progress → Waiting (client / partner / other team) →
// Fix ready → Verifying → Resolved, only along the allowed steps below; a resolved case may be reopened (it counts in
// the reopen rate). Closing is its own command (AC5). Waiting names whom the case waits on.
import { z } from 'zod';
import { defineCommand, NotFound, RuleViolation, ValidationFailed } from '../../kernel/index.ts';
import { casesPermissions } from '../permissions.ts';
import { lockCase, updateCase } from '../repository.ts';

const TARGETS = ['triaged', 'in_progress', 'waiting', 'fix_ready', 'verifying', 'resolved'] as const;
type Status = (typeof TARGETS)[number] | 'new' | 'closed';
const NEXT: Record<Status, readonly Status[]> = {
  new: ['triaged', 'waiting'],
  triaged: ['in_progress', 'waiting'],
  in_progress: ['waiting', 'fix_ready'],
  waiting: ['triaged', 'in_progress', 'fix_ready'],
  fix_ready: ['verifying', 'in_progress'],
  verifying: ['resolved', 'in_progress'],
  resolved: ['in_progress'],
  closed: [],
};

export const setCaseStatus = defineCommand({
  name: 'cases.caseStatus.set',
  permission: casesPermissions.setCaseStatus,
  input: z.object({
    caseId: z.uuid(),
    status: z.enum(TARGETS),
    waitingOn: z.enum(['client', 'partner', 'other_team']).optional(),
  }),
  describe: (i) => `Set case ${i.caseId} to ${i.status}`,
  handle: async (ctx, i) => {
    const c = await lockCase(ctx.tx, i.caseId);
    if (!c) throw new NotFound('case', i.caseId);
    if (!NEXT[c.status].includes(i.status))
      throw new RuleViolation('case-rules States', `a ${c.status} case cannot move to ${i.status}`);
    if ((i.status === 'waiting') !== (i.waitingOn !== undefined))
      throw new ValidationFailed([
        { path: 'waitingOn', message: 'whom the case waits on, only when waiting' },
      ]);
    const after = { status: i.status, waitingOn: i.waitingOn ?? null };
    await updateCase(ctx.tx, c.id, after);
    const reopened = c.status === 'resolved';
    ctx.emit(
      'cases.case.statusChanged',
      { caseId: c.id, from: c.status, to: i.status, reopened },
      c.clientId,
    );
    return {
      result: { id: c.id, status: i.status },
      audit: {
        objectType: 'case',
        objectId: c.id,
        clientId: c.clientId,
        before: { status: c.status, waitingOn: c.waitingOn },
        after,
      },
    };
  },
});
