// Vlad, 24 Dec: the central agent compares a letter with what the store's forms still lack, so one letter answers several
// questions at once (work.openFields.read, D-88). Only the stores the text itself names: the letter is not sorted yet, and
// the whole list would go to the model for nothing. People's names and addresses are never asked for, as in form-findings.ts.
import { aiAgentActor, type Kernel } from '@ocs/core/kernel';
import type { siteList } from '@ocs/core/org';
import { openFields } from '@ocs/core/work';

/** Stores compared per letter: a ceiling on what one question costs. */
const STORES = 5;
type Site = Awaited<ReturnType<typeof siteList.handle>>[number];

export interface EmptyAnswer {
  readonly projectId: string;
  /** What the model names the question by; the ids stay here. */
  readonly ref: string;
  readonly question: string;
  readonly format: string;
  readonly requestId: string;
  readonly field: string;
}

const words = (s: string) =>
  ` ${s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()} `;
/** The stores a text names by project ID or by name; a very short name is no sign of a store. */
export const namedStores = <S extends Pick<Site, 'projectId' | 'name'>>(
  text: string,
  sites: readonly S[],
) => {
  const said = words(text);
  return sites
    .filter((s) => said.includes(words(s.projectId)) || (s.name.length > 3 && said.includes(words(s.name))))
    .slice(0, STORES);
};

/** Open questions with a plain answer: one that waits for a person already, a file or a checklist item is left out. */
export async function emptyAnswersOf(
  kernel: Pick<Kernel, 'read'>,
  sites: readonly Site[],
): Promise<EmptyAnswer[]> {
  const out: EmptyAnswer[] = [];
  for (const { id: siteId, projectId } of sites) {
    const { stores } = await kernel.read(openFields, aiAgentActor(), { siteId });
    for (const f of stores[0]?.fields ?? []) {
      const { requestId, field } = (f.input ?? {}) as { requestId?: string; field?: string };
      if (f.tool !== 'forms.answer.propose' || f.by !== 'you' || f.waiting > 0) continue;
      if (!requestId || !field || f.format.startsWith('{')) continue;
      if (f.format === 'e-mail address' || field.includes('contact')) continue;
      const ref = `${requestId.slice(0, 8)}:${field}`;
      out.push({ projectId, ref, question: f.label, format: f.format, requestId, field });
    }
  }
  return out;
}
