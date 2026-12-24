// The case mailbox (E7, D-08), read only: OCS never sends, answers, moves or marks a letter.
export interface LetterFile {
  /** Which of the attachmentNames it is. */
  readonly position: number;
  readonly data: Uint8Array;
}
export interface MailboxLetter {
  readonly messageId: string;
  readonly references: string[];
  /** 'out': written by one of our own people, with the mailbox in copy. */
  readonly direction: 'in' | 'out';
  readonly fromAddress: string;
  readonly fromName: string | null;
  readonly subject: string;
  readonly body: string;
  readonly attachmentNames: string[];
  /** The files of the letter, when the mailbox was asked for them and the letter was read whole. */
  readonly files: readonly LetterFile[];
  readonly sentAt: string;
}
/** How far the mailbox was read. A new `validity` means that the server numbered its letters anew. */
export interface MailboxCursor {
  readonly validity: string;
  readonly uid: number;
}
export interface MailboxPage {
  readonly letters: readonly MailboxLetter[];
  /** Letters that could not be read at all. */
  readonly unreadable: number;
  readonly cursor: MailboxCursor;
}
export interface CaseMailbox {
  /** The next letters after the cursor, oldest first; without one, those of the last days. */
  readonly next: (after: MailboxCursor | null) => Promise<MailboxPage>;
}
