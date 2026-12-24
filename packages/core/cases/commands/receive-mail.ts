// cases.mail.receive — E7 AC1–AC2 (D-08, case-rules "Mail in"): letters of the case mailbox come into OCS. The system actor
// only, from the mail job. A letter is kept once by its Message-ID, so the same read twice changes nothing. A letter with
// the tag [CS-nnnn], or of a thread already in a case, goes to that case; any other waits in the inbox for a person.
// The audit names letters by id and never holds their text or an address.
import { z } from 'zod';
import { defineCommand } from '../../kernel/index.ts';
import { caseByNumber, caseOfThread, insertLetter, threadsOf } from '../repository.ts';
import { casesPermissions } from '../permissions.ts';
import { taggedCase, threadOfLetter } from '../rules/mail-match.ts';

const messageId = z.string().trim().min(3).max(998);
export const MAX_LETTER = 100_000;

export const receiveMail = defineCommand({
  name: 'cases.mail.receive',
  permission: casesPermissions.receiveMail,
  input: z.object({
    letters: z
      .array(
        z.strictObject({
          messageId,
          /** Oldest first: the References header, then In-Reply-To. */
          references: z.array(messageId).max(200).default([]),
          direction: z.enum(['in', 'out']),
          fromAddress: z.string().trim().min(3).max(320),
          fromName: z.string().trim().max(200).nullable(),
          subject: z.string().trim().max(998),
          body: z.string().max(MAX_LETTER),
          attachmentNames: z.array(z.string().trim().min(1).max(255)).max(100).default([]),
          sentAt: z.coerce.date(),
        }),
      )
      .min(1)
      .max(100),
  }),
  describe: (i) => `Receive ${String(i.letters.length)} letter(s) of the case mailbox`,
  handle: async (ctx, i) => {
    const ids = i.letters.flatMap((l) => [l.messageId, ...l.references]);
    const known = new Map((await threadsOf(ctx.tx, ids)).map((r) => [r.messageId, r.threadId]));
    const linked: string[] = [];
    const inbox: string[] = [];
    let repeated = 0;
    // Oldest first, so an answer finds the letter it answers.
    for (const l of [...i.letters].sort((a, b) => a.sentAt.getTime() - b.sentAt.getTime())) {
      if (known.has(l.messageId)) {
        repeated += 1;
        continue;
      }
      const { references, ...letter } = l;
      const threadId = threadOfLetter({ messageId: l.messageId, references }, known);
      known.set(l.messageId, threadId);
      const number = taggedCase(l.subject);
      const found =
        (number === null ? undefined : await caseByNumber(ctx.tx, number)) ??
        (await caseOfThread(ctx.tx, threadId));
      const id = ctx.newId();
      await insertLetter(ctx.tx, {
        ...letter,
        ...{ id, threadId, receivedAt: ctx.now },
        ...(found
          ? { state: 'linked' as const, caseId: found.id, clientId: found.clientId, decidedAt: ctx.now }
          : { state: 'inbox' as const }),
      });
      (found ? linked : inbox).push(id);
    }
    const result = { linked: linked.length, inbox: inbox.length, repeated };
    if (linked.length + inbox.length === 0) return { result, audit: null };
    ctx.emit('cases.mail.received', { linked: linked.length, inbox: inbox.length }, null);
    return {
      result,
      audit: {
        objectType: 'case_mail',
        objectId: 'mailbox',
        clientId: null,
        before: null,
        after: { linked, inbox },
      },
    };
  },
});
