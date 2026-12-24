// E7 AC2: what a letter seems to be about, from what it names itself: a case number, or the Project ID of a store. A
// suggestion only; a person decides (case-rules "Mail in").
interface Named {
  readonly id: string;
  readonly number: string;
  readonly status: string;
  readonly siteId: string | null;
}
interface Store {
  readonly id: string;
  readonly projectId: string;
  readonly clientId: string;
}
const words = (text: string) => new Set(text.toUpperCase().match(/[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*/gu) ?? []);

export function suggestFor<C extends Named, S extends Store>(
  letter: { readonly subject: string; readonly body: string },
  cases: readonly C[],
  sites: readonly S[],
): { readonly site: S | null; readonly cases: readonly C[] } {
  // The subject says it better than the text, which may quote older letters.
  for (const text of [letter.subject, letter.body]) {
    const said = words(text);
    const numbered = cases.filter((c) => said.has(c.number.toUpperCase()));
    const stores = sites.filter((s) => said.has(s.projectId.toUpperCase()));
    const site = stores.length === 1 ? (stores[0] ?? null) : null;
    if (numbered.length > 0) return { site, cases: numbered };
    if (site) return { site, cases: cases.filter((c) => c.siteId === site.id && c.status !== 'closed') };
  }
  return { site: null, cases: [] };
}
/** The subject without "RE:", "FW:", "回复:" and the like, for the title of a new case. */
export const plainSubject = (subject: string) =>
  subject
    .replace(/^(?:\s*(?:re|aw|fw|fwd|wg|sv|rv|回复|答复|转发)\s*[:：])+/i, '')
    .trim()
    .slice(0, 200);
