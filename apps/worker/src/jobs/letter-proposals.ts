// D-07, E7: the central agent reads the letters that wait for a person, one by one, and enters what each says
// (agent-findings.ts): a person still sorts the letter. Only client letters of the last 7 days, each once: a letter with a
// proposal, also a decided one, is not read again.
import { caseList, mailInbox } from '@ocs/core/cases';
import { aiAgentActor, type Kernel } from '@ocs/core/kernel';
import { siteList } from '@ocs/core/org';
import { openActions, openAiProposals } from '@ocs/core/work';
import { letterReading, ReaderError, type LetterReader } from '../adapters/letter-reader/index.ts';
import { openWorkFor, putFindings } from './agent-findings.ts';
import { emptyAnswersOf, namedStores } from './empty-answers.ts';

const WEEK_MS = 7 * 86_400_000;
/** Letters asked about in one run: a ceiling on cost when many come at once. */
const PER_RUN = 20;
/** A letter the model cannot answer is left to people after this many runs: every try costs. */
const TRIES = 3;

export function letterProposalsJob(kernel: Pick<Kernel, 'execute' | 'read'>, reader: LetterReader) {
  const actor = aiAgentActor();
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
        const letter = { subject: m.subject, body: m.body, sentAt: m.sentAt.toISOString() };
        const empty = await emptyAnswersOf(kernel, namedStores(`${m.subject} ${m.body}`, sites));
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
