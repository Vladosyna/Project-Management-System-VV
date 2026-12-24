// IMAP client of the case mailbox (07-integrations "Aliyun enterprise mail"). The folder is opened read only, over TLS. Nothing of
// a letter, an address or the password is logged.
import { ImapFlow } from 'imapflow';
import { readLetter } from './letter.ts';
import type { CaseMailbox, MailboxLetter } from './port.ts';

export interface CaseMailboxOptions {
  readonly host: string;
  readonly port: number;
  readonly user: string;
  readonly password: string;
  /** The mail domains of our own people: their letters are our answers. */
  readonly ownDomains: readonly string[];
  /** D-95: only where files can be scanned and stored. */
  readonly withFiles?: boolean;
  readonly now?: () => Date;
  /** For the test against a local server only. */
  readonly secure?: boolean;
}
export const mailboxLimits = {
  /** After a restart the last days are read again; known letters stay as they are. */
  daysBack: 14,
  perRun: 50,
  /** The text comes before the files: of a bigger letter only the start is read. */
  bytesPerLetter: 5 * 1024 * 1024,
  /** With files: more than mail servers let through; of a bigger letter the text and the names are kept. */
  bytesWithFiles: 40 * 1024 * 1024,
  /** Read in one run at most, and the letter that goes over it; the rest comes with the next run. */
  bytesPerRun: 60 * 1024 * 1024,
} as const;

export function createCaseMailbox(o: CaseMailboxOptions): CaseMailbox {
  const maxLength = o.withFiles ? mailboxLimits.bytesWithFiles : mailboxLimits.bytesPerLetter;
  return {
    next: async (after) => {
      const imap = new ImapFlow({
        ...{ host: o.host, port: o.port, secure: o.secure ?? true, logger: false },
        auth: { user: o.user, pass: o.password },
        ...{ connectionTimeout: 30_000, greetingTimeout: 15_000, socketTimeout: 60_000 },
      });
      // A connection lost between two commands is told here; the command that waits fails by itself.
      imap.on('error', () => undefined);
      await imap.connect();
      try {
        const box = await imap.mailboxOpen('INBOX', { readOnly: true });
        const validity = String(box.uidValidity);
        const from = after?.validity === validity ? after.uid : null;
        const since = new Date((o.now?.() ?? new Date()).getTime() - mailboxLimits.daysBack * 86_400_000);
        const range = from === null ? { since } : { uid: `${String(from + 1)}:*` };
        const found = await imap.search(range, { uid: true });
        // "n:*" always names the last letter, also one read before.
        const uids = (Array.isArray(found) ? found : [])
          .filter((uid) => uid > (from ?? 0))
          .sort((a, b) => a - b);
        const letters: MailboxLetter[] = [];
        let unreadable = 0;
        let bytes = 0;
        let uid = from ?? 0;
        for (const next of uids.slice(0, mailboxLimits.perRun)) {
          if (bytes >= mailboxLimits.bytesPerRun) break;
          const m = await imap.fetchOne(
            String(next),
            { internalDate: true, source: { start: 0, maxLength } },
            { uid: true },
          );
          uid = next;
          // Taken out of the mailbox since the search.
          if (!m || !m.source) continue;
          bytes += m.source.length;
          // Cut off: its last file is not whole, so none is taken.
          const whole = m.source.length < maxLength;
          const arrived = new Date(m.internalDate ?? since);
          await readLetter(m.source, arrived, o.ownDomains, o.withFiles === true && whole).then(
            (l) => letters.push(l),
            () => (unreadable += 1),
          );
        }
        return { letters, unreadable, cursor: { validity, uid } };
      } finally {
        await imap.logout().catch(() => {
          imap.close();
        });
      }
    },
  };
}
