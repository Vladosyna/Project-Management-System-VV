// One letter as it lies in the mailbox → what OCS keeps: plain text, the names of its files and, when asked (D-95),
// the files; never the HTML.
import { createHash } from 'node:crypto';
import { simpleParser } from 'mailparser';
import type { MailboxLetter } from './port.ts';

/** The limits of cases.mail.receive. */
const MAX = { body: 100_000, id: 998, references: 200, files: 100 } as const;
// PostgreSQL keeps no NUL character.
const clean = (text: string | undefined, max: number) =>
  (text ?? '').replaceAll('\0', '').trim().slice(0, max);
const usable = (id: string) => id.length >= 3 && id.length <= MAX.id;

export async function readLetter(
  source: Buffer,
  arrivedAt: Date,
  ownDomains: readonly string[],
  withFiles = false,
): Promise<MailboxLetter> {
  const mail = await simpleParser(source, { skipImageLinks: true, skipTextToHtml: true });
  const from = mail.from?.value[0];
  const fromAddress = clean(from?.address, 320).toLowerCase();
  const domain = fromAddress.split('@').at(-1) ?? '';
  const id = clean(mail.messageId, 10_000);
  const refs = [mail.references ?? [], mail.inReplyTo ?? []].flat().map((r) => clean(r, 10_000));
  const { date } = mail;
  const named = mail.attachments
    .map((a) => ({ name: clean(a.filename, 255), data: a.content }))
    .filter((a) => a.name !== '')
    .slice(0, MAX.files);
  // A sender's clock may be wrong: a letter was never written after it came.
  const sentAt = date && !Number.isNaN(date.getTime()) && date < arrivedAt ? date : arrivedAt;
  return {
    // Without a Message-ID the content names the letter, so that it is still kept once.
    messageId: usable(id) ? id : `<${createHash('sha256').update(source).digest('hex')}@no-message-id>`,
    references: [...new Set(refs.filter(usable))].slice(-MAX.references),
    direction: ownDomains.includes(domain) ? 'out' : 'in',
    fromAddress: fromAddress.length >= 3 ? fromAddress : 'unknown',
    fromName: clean(from?.name, 200) || null,
    subject: clean(mail.subject, 998),
    body: clean(mail.text, MAX.body),
    attachmentNames: named.map((a) => a.name),
    files: withFiles
      ? named.flatMap((a, position) => (a.data.length > 0 ? [{ position, data: a.data }] : []))
      : [],
    sentAt: sentAt.toISOString(),
  };
}
