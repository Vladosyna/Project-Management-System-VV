// D-07, E7: the central agent reads the letters that wait for a person, one by one, and enters what each says
// (agent-findings.ts): a person still sorts the letter. Only client letters of the last 7 days, each once: a letter with a
// proposal, also a decided one, is not read again.
import { caseList, mailFile, mailInbox } from '@ocs/core/cases';
import { aiAgentActor, type Kernel } from '@ocs/core/kernel';
import { siteList } from '@ocs/core/org';
import { openActions, openAiProposals } from '@ocs/core/work';
import { documentText, READ_MAX, READABLE } from '../document-text.ts';
import { letterReading, ReaderError, type LetterReader } from '../adapters/letter-reader/index.ts';
import type { ObjectStore } from '../adapters/object-store/index.ts';
import { openWorkFor, putFindings } from './agent-findings.ts';
import { emptyAnswersOf, namedStores } from './empty-answers.ts';

const WEEK_MS = 7 * 86_400_000;
/** Letters asked about in one run: a ceiling on cost when many come at once. */
const PER_RUN = 20;
/** A letter the model cannot answer is left to people after this many runs: every try costs. */
const TRIES = 3;

/** Files of one letter that are read; a letter with more is a delivery of papers for a person. */
const FILES_PER_LETTER = 5;

interface Waiting {
  files: readonly { id: string; mimeType: string; sizeBytes: number }[];
}

/** `fileStore`: where the kept files of letters are (D-95); without it only the letters themselves are read. */
export function letterProposalsJob(
  kernel: Pick<Kernel, 'execute' | 'read'>,
  reader: LetterReader,
  fileStore?: Pick<ObjectStore, 'get'>,
) {
  const actor = aiAgentActor();
  /** The text of the letter's Word, Excel and PDF files. One that cannot be read never holds up the letter. */
  const textsOf = async (letter: Waiting) => {
    const texts: { name: string; text: string }[] = [];
    if (!fileStore) return texts;
    const readable = letter.files.filter((f) => READABLE.includes(f.mimeType) && f.sizeBytes <= READ_MAX);
    for (const { id: fileId } of readable.slice(0, FILES_PER_LETTER)) {
      try {
        const { objectKey, name, mimeType } = await kernel.read(mailFile, actor, { fileId });
        const text = await documentText(await fileStore.get(objectKey), mimeType);
        if (text) texts.push({ name, text });
      } catch {
        // The person who sorts the letter opens the file.
      }
    }
    return texts;
  };
  const alreadyRead = new Set<string>();
  const tries = new Map<string, number>();
  return async (now: Date) => {
    const run = { proposed: 0, nothing: 0, failed: 0 };
    const [open, decided] = await Promise.all([
      kernel.read(openAiProposals, actor, {}),
      kernel.read(openAiProposals, actor, { state: 'decided' }),
    ]);
    const known = new Set([...open, ...decided].map((p) => p.source.ref));
    const refOf = (id: string) => `case_mail:${id}`;
    const waiting = (await kernel.read(mailInbox, actor, { limit: 200 }))
      .filter((m) => m.direction === 'in' && now.getTime() - m.receivedAt.getTime() < WEEK_MS)
      .filter((m) => !known.has(refOf(m.id)) && !alreadyRead.has(m.id))
      .slice(0, PER_RUN);
    if (waiting.length === 0) return run;
    const sites = await kernel.read(siteList, actor, {});
    const work = {
      cases: await kernel.read(caseList, actor, {}),
      tasks: await kernel.read(openActions, actor, {}),
    };
    const question = {
      stores: sites.map((s) => ({ projectId: s.projectId, name: s.name, city: s.cityName })),
      ...openWorkFor(work, sites),
    };
    for (const m of waiting) {
      try {
        const files = await textsOf(m);
        const letter = { subject: m.subject, body: m.body, sentAt: m.sentAt.toISOString(), files };
        const said = [m.subject, m.body, ...files.map((f) => f.text)].join(' ');
        const empty = await emptyAnswersOf(kernel, namedStores(said, sites));
        const emptyFields = empty.map((e) => ({
          ...{ projectId: e.projectId, ref: e.ref, question: e.question, format: e.format },
        }));
        const { findings } = letterReading.parse(await reader.read({ letter, ...question, emptyFields }));
        const from = { kind: 'mail' as const, ref: refOf(m.id), label: m.subject, saidAt: m.sentAt };
        const written = await putFindings(kernel, { findings, sites, work, from, now, empty });
        alreadyRead.add(m.id);
        run.proposed += written;
        if (written === 0) run.nothing += 1;
      } catch (e) {
        // The provider is away or answered in another shape: read again at the next run.
        run.failed += 1;
        if (e instanceof ReaderError && e.away) continue;
        const tried = (tries.get(m.id) ?? 0) + 1;
        tries.set(m.id, tried);
        if (tried >= TRIES) alreadyRead.add(m.id);
      }
    }
    return run;
  };
}
