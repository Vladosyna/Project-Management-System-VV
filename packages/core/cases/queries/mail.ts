// cases.mailInbox.read and cases.caseMail.read — E7 AC2–AC3: the letters that wait for a person, longest waiting first, and
// the letters of one case, oldest first. Staff only.
import { z } from 'zod';
import { defineQuery, NotFound } from '../../kernel/index.ts';
import { caseById, inboxLetters, type LetterRow, lettersOfCase } from '../repository.ts';
import { casesPermissions } from '../permissions.ts';
import { unsortedTooLong } from '../rules/case-alerts.ts';

const letter = (m: LetterRow) => ({
  ...{ id: m.id, threadId: m.threadId, direction: m.direction, subject: m.subject, body: m.body },
  ...{ fromAddress: m.fromAddress, fromName: m.fromName, attachmentNames: m.attachmentNames },
  ...{ sentAt: m.sentAt, receivedAt: m.receivedAt },
});

export const mailInbox = defineQuery({
  name: 'cases.mailInbox.read',
  permission: casesPermissions.mailInbox,
  input: z.object({ limit: z.coerce.number().int().min(1).max(200).default(100) }),
  handle: async (ctx, i) =>
    (await inboxLetters(ctx.tx, i.limit)).map((m) => ({
      ...letter(m),
      /** R23: a letter has no store, so no action is raised; the list marks it. */
      late: unsortedTooLong(m.receivedAt, ctx.now),
    })),
});

export const caseLetters = defineQuery({
  name: 'cases.caseMail.read',
  permission: casesPermissions.caseLetters,
  input: z.object({ caseId: z.uuid() }),
  handle: async (ctx, i) => {
    if (!(await caseById(ctx.tx, i.caseId))) throw new NotFound('case', i.caseId);
    return (await lettersOfCase(ctx.tx, i.caseId)).map((m) => ({
      ...letter(m),
      /** Null: it came here by its tag or its thread. */
      linkedBy: m.decidedBy,
    }));
  },
});
