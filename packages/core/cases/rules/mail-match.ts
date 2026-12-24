// Where a letter belongs (case-rules "Mail in", D-08): the tag [CS-nnnn] in the subject names the case; otherwise a letter of
// a known thread goes where the thread went. Anything else waits in the inbox for a person.

/** The case number in the subject's tag; null without a tag, or with two different ones (a person decides). */
export function taggedCase(subject: string): number | null {
  const found = new Set([...subject.matchAll(/\[CS-(\d{1,9})\]/gi)].map((m) => Number(m[1])));
  const [only] = found;
  return found.size === 1 && only !== undefined ? only : null;
}

/** The thread of a letter: that of a letter it answers, else the first one it refers to, else its own. */
export function threadOfLetter(
  letter: { readonly messageId: string; readonly references: readonly string[] },
  known: ReadonlyMap<string, string>,
): string {
  // The latest reference first: it is the letter answered.
  for (const id of [...letter.references].reverse()) {
    const thread = known.get(id);
    if (thread !== undefined) return thread;
  }
  return letter.references[0] ?? letter.messageId;
}
