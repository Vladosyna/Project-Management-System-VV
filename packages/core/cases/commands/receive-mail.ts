// cases.mail.receive — E7 AC1–AC2 (D-08, case-rules "Mail in"): letters of the case mailbox come into OCS. The system actor
// only, from the mail job. A letter is kept once by its Message-ID, so the same read twice changes nothing. A letter with
// the tag [CS-nnnn], or of a thread already in a case, goes to that case; any other waits in the inbox for a person.
// D-95: its files are already in object storage; a letter known without them gets them when it is read again.
// The audit names letters by id and never holds their text or an address.
import { z } from 'zod';
import { filePolicy } from '../../files/index.ts';
import { defineCommand } from '../../kernel/index.ts';
import { caseByNumber, caseOfThread, insertLetter, insertLetterFiles, threadsOf } from '../repository.ts';
import { casesPermissions } from '../permissions.ts';
import { taggedCase, threadOfLetter } from '../rules/mail-match.ts';

const messageId = z.string().trim().min(3).max(998);
export const MAX_LETTER = 100_000;
const letterFile = z.strictObject({
  /** Which of the letter's attachmentNames it is. */
  position: z.number().int().min(0).max(99),
  objectKey: z.string().regex(/^mail\/[0-9a-f]{64}\/[0-9]{1,2}-[0-9a-f]{64}$/),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  sizeBytes: z.number().int().positive().max(filePolicy.maxBytes),
  mimeType: z.enum(filePolicy.mimeTypes),
});

export const receiveMail = defineCommand({
  name: 'cases.mail.receive',
  permission: casesPermissions.receiveMail,
  input: z.object({
    letters: z
      .array(
        z
          .strictObject({
            messageId,
            /** Oldest first: the References header, then In-Reply-To. */
            references: z.array(messageId).max(200).default([]),
            direction: z.enum(['in', 'out']),
            fromAddress: z.string().trim().min(3).max(320),
            fromName: z.string().trim().max(200).nullable(),
            subject: z.string().trim().max(998),
            body: z.string().max(MAX_LETTER),
            attachmentNames: z.array(z.string().trim().min(1).max(255)).max(100).default([]),
            /** Those of an accepted type that the virus scan passed. */
            files: z.array(letterFile).max(100).default([]),
            sentAt: z.coerce.date(),
          })
          .refine(
            (l) => l.files.every((f) => f.position < l.attachmentNames.length),
            'a file without a name',
          ),
      )
      .min(1)
      .max(100),
  }),
  describe: (i) => `Receive ${String(i.letters.length)} letter(s) of the case mailbox`,
  handle: async (ctx, i) => {
    const ids = i.letters.flatMap((l) => [l.messageId, ...l.references]);
    const rows = await threadsOf(ctx.tx, ids);
    const known = new Map(rows.map((r) => [r.messageId, r.threadId]));
    const mailIds = new Map(rows.map((r) => [r.messageId, r.id]));
    const linked: string[] = [];
    const inbox: string[] = [];
    const files: string[] = [];
    const keep = async (mailId: string, of: z.infer<typeof letterFile>[]) => {
      const kept = of.map((f) => ({ ...f, id: ctx.newId(), mailId, createdAt: ctx.now }));
      files.push(...(await insertLetterFiles(ctx.tx, kept)).map((f) => f.id));
    };
    let repeated = 0;
    // Oldest first, so an answer finds the letter it answers.
    for (const l of [...i.letters].sort((a, b) => a.sentAt.getTime() - b.sentAt.getTime())) {
      if (known.has(l.messageId)) {
        repeated += 1;
        await keep(mailIds.get(l.messageId) ?? '', l.files);
        continue;
      }
      const { references, files: came, ...letter } = l;
      const threadId = threadOfLetter({ messageId: l.messageId, references }, known);
      known.set(l.messageId, threadId);
      const number = taggedCase(l.subject);
      const found =
        (number === null ? undefined : await caseByNumber(ctx.tx, number)) ??
        (await caseOfThread(ctx.tx, threadId));
      const id = ctx.newId();
      mailIds.set(l.messageId, id);
      await insertLetter(ctx.tx, {
        ...letter,
        ...{ id, threadId, receivedAt: ctx.now },
        ...(found
          ? { state: 'linked' as const, caseId: found.id, clientId: found.clientId, decidedAt: ctx.now }
          : { state: 'inbox' as const }),
      });
      await keep(id, came);
      (found ? linked : inbox).push(id);
    }
    const result = { linked: linked.length, inbox: inbox.length, repeated, files: files.length };
    if (linked.length + inbox.length + files.length === 0) return { result, audit: null };
    if (linked.length + inbox.length > 0)
      ctx.emit('cases.mail.received', { linked: linked.length, inbox: inbox.length }, null);
    return {
      result,
      audit: {
        objectType: 'case_mail',
        objectId: 'mailbox',
        clientId: null,
        before: null,
        after: { linked, inbox, files },
      },
    };
  },
});
