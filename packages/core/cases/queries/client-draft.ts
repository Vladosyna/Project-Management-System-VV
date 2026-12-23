// cases.clientDraft.read — E7 AC4 (the .eml download), case-rules "Mail in", COMPANY-05: the text of an update to the
// client on one shared case, for a person to open in the own mail program, check, address and send. OCS never sends it.
// Only what the client may see: the client title, the simple status, the committed date and the published updates since
// the client last wrote (else the last one). The tag [CS-nnnn] in the subject brings the reply back to the case.
import { z } from 'zod';
import { defineQuery, NotFound, RuleViolation } from '../../kernel/index.ts';
import { clientStatus } from '../client-status.ts';
import { casesPermissions } from '../permissions.ts';
import { caseById, caseNumber, threadOf } from '../repository.ts';

const STATUS = {
  received: 'Received',
  investigating: 'Investigating',
  fix_in_progress: 'Fix in progress',
  waiting_on_you: 'Waiting on you',
  resolved: 'Resolved',
} as const;

export const clientDraft = defineQuery({
  name: 'cases.clientDraft.read',
  permission: casesPermissions.clientDraft,
  input: z.object({ caseId: z.uuid() }),
  handle: async (ctx, i) => {
    const c = await caseById(ctx.tx, i.caseId);
    if (!c) throw new NotFound('case', i.caseId);
    if (c.visibility !== 'client' || !c.clientTitle)
      throw new RuleViolation(
        'case-rules Visibility',
        'open the case to the client first, with its client title',
      );
    const number = caseNumber(c.number);
    const shown = (await threadOf(ctx.tx, [c.id])).filter((m) => m.audience === 'client');
    const asked = shown.findLastIndex((m) => m.authorKind === 'client');
    const since = shown.slice(asked + 1);
    const updates = (since.length > 0 ? since : shown.filter((m) => m.authorKind !== 'client').slice(-1)).map(
      (m) => m.body,
    );
    const lines = [
      'Hello,',
      '',
      `An update on ${number}, ${c.clientTitle}.`,
      '',
      `Status: ${STATUS[clientStatus(c)]}`,
      ...(c.committedClientDate ? [`Planned date: ${c.committedClientDate}`] : []),
      ...updates.flatMap((u) => ['', u]),
      '',
      `Please keep [${number}] in the subject when you reply.`,
      '',
    ];
    return { number, subject: `[${number}] ${c.clientTitle}`, text: lines.join('\n') };
  },
});
