import type { CaseMailbox, MailboxLetter } from './port.ts';

/** A mailbox in memory: `letters[n]` has the number n + 1; `perRun` at a time. */
export const fakeCaseMailbox = (letters: readonly MailboxLetter[], perRun = 50): CaseMailbox => ({
  next: (after) => {
    const from = after?.uid ?? 0;
    const page = letters.slice(from, from + perRun);
    return Promise.resolve({
      ...{ letters: page, unreadable: 0 },
      cursor: { validity: '1', uid: from + page.length },
    });
  },
});
