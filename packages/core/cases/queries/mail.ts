// cases.mailInbox.read and cases.caseMail.read — E7 AC2–AC3: the letters that wait for a person, longest waiting first, and
// the letters of one case, oldest first. Staff only.
// cases.mailFile.read — D-95: where a kept file of a letter is, so that the API can hand over its bytes.
import { z } from 'zod';
import { defineQuery, NotFound, type QueryContext } from '../../kernel/index.ts';
import {
  caseById,
  filesOfLetters,
  inboxLetters,
  letterFile,
  type LetterRow,
  lettersOfCase,
} from '../repository.ts';
import { casesPermissions } from '../permissions.ts';
import { unsortedTooLong } from '../rules/case-alerts.ts';

const oneLetter = (m: LetterRow) => ({
  ...{ id: m.id, threadId: m.threadId, direction: m.direction, subject: m.subject, body: m.body },
  ...{ fromAddress: m.fromAddress, fromName: m.fromName, attachmentNames: m.attachmentNames },
  ...{ sentAt: m.sentAt, receivedAt: m.receivedAt },
});

/** The letters with their kept files; a name without a file was not kept (type, size, virus scan) and is only in the mailbox. */
async function withFiles(ctx: QueryContext, rows: readonly LetterRow[]) {
  const files = await filesOfLetters(
    ctx.tx,
    rows.map((m) => m.id),
  );
  return (m: LetterRow) => ({
    ...oneLetter(m),
    files: files
      .filter((f) => f.mailId === m.id)
      .map((f) => ({ id: f.id, position: f.position, mimeType: f.mimeType, sizeBytes: f.sizeBytes })),
  });
}

export const mailInbox = defineQuery({
  name: 'cases.mailInbox.read',
  permission: casesPermissions.mailInbox,
  input: z.object({ limit: z.coerce.number().int().min(1).max(200).default(100) }),
  handle: async (ctx, i) => {
    const rows = await inboxLetters(ctx.tx, i.limit);
    const letter = await withFiles(ctx, rows);
    return rows.map((m) => ({
      ...letter(m),
      /** R23: a letter has no store, so no action is raised; the list marks it. */
      late: unsortedTooLong(m.receivedAt, ctx.now),
    }));
  },
});

export const caseLetters = defineQuery({
  name: 'cases.caseMail.read',
  permission: casesPermissions.caseLetters,
  input: z.object({ caseId: z.uuid() }),
  handle: async (ctx, i) => {
    if (!(await caseById(ctx.tx, i.caseId))) throw new NotFound('case', i.caseId);
    const rows = await lettersOfCase(ctx.tx, i.caseId);
    const letter = await withFiles(ctx, rows);
    return rows.map((m) => ({
      ...letter(m),
      /** Null: it came here by its tag or its thread. */
      linkedBy: m.decidedBy,
    }));
  },
});

/** The roles of cases.mailInbox.read. */
const INBOX_ROLES: readonly string[] = ['director', 'pm', 'ai_agent'];

export const mailFile = defineQuery({
  name: 'cases.mailFile.read',
  permission: casesPermissions.mailFile,
  input: z.object({ fileId: z.uuid() }),
  handle: async (ctx, i) => {
    const found = await letterFile(ctx.tx, i.fileId);
    // As for the letters themselves: who does not see the inbox opens a file only once its letter is in a case.
    const seesInbox = ctx.actor.roles.some((r) => INBOX_ROLES.includes(r));
    if (!found || (found.state !== 'linked' && !seesInbox)) throw new NotFound('case_mail_file', i.fileId);
    const { objectKey, mimeType, position } = found.file;
    return { objectKey, name: found.names[position] ?? 'file', mimeType };
  },
});
