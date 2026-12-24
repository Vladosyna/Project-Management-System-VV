// Case mailbox job (E7 AC1–AC2, D-08): new letters come into OCS through cases.mail.receive, as the system actor. Nothing is sent
// or changed in the mailbox. How far it was read is kept in memory: after a restart the last days are read again, and a
// letter known by its Message-ID changes nothing. Logs carry counts, never a subject, an address or a text.
import { receiveMail } from '@ocs/core/cases';
import { systemActor, type Kernel } from '@ocs/core/kernel';
import type { FileKeeper } from './letter-files.ts';
import type { CaseMailbox, MailboxCursor, MailboxLetter } from '../adapters/case-mailbox/index.ts';

export function caseMailJob(kernel: Pick<Kernel, 'execute'>, mailbox: CaseMailbox, keep?: FileKeeper) {
  const actor = systemActor('case-mail');
  let read: MailboxCursor | null = null;
  type Kept = Omit<MailboxLetter, 'files'> & { files: Awaited<ReturnType<FileKeeper>>['files'] };
  const receive = (letters: readonly Kept[]) =>
    kernel.execute(receiveMail, actor, { letters: [...letters] }, 'system');
  return async () => {
    const page = await mailbox.next(read);
    const run = { linked: 0, inbox: 0, repeated: 0, failed: page.unreadable, files: 0, filesLeft: 0 };
    const count = (r: Awaited<ReturnType<typeof receive>>) => {
      run.linked += r.linked;
      run.inbox += r.inbox;
      run.repeated += r.repeated;
      run.files += r.files;
    };
    const letters: Kept[] = [];
    for (const letter of page.letters) {
      const { files, left } = keep ? await keep(letter) : { files: [], left: 0 };
      letters.push({ ...letter, files });
      run.filesLeft += left;
    }
    if (page.letters.length > 0) {
      try {
        count(await receive(letters));
      } catch (error) {
        // One bad letter must not hold up the others: one by one, and only what fails is left out.
        let refused = 0;
        for (const letter of letters)
          await receive([letter]).then(count, () => {
            refused += 1;
          });
        // None went in: the database is away, not a letter bad. The same letters are read again.
        if (refused === page.letters.length) throw error;
        run.failed += refused;
      }
    }
    read = page.cursor;
    return run;
  };
}
