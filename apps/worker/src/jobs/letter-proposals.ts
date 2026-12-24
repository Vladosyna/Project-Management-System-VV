// D-07, E7: the central agent reads the letters that wait for a person, one by one, and enters what each says
// (agent-findings.ts): a person still sorts the letter. Only client letters of the last 7 days, each once: a letter with a
// proposal, also a decided one, is not read again.
import { caseList, mailInbox } from '@ocs/core/cases';
import { aiAgentActor, type Kernel } from '@ocs/core/kernel';
import { siteList } from '@ocs/core/org';
import { openAiProposals } from '@ocs/core/work';
import { letterReading, type LetterReader } from '../adapters/letter-reader/index.ts';
import { putFindings } from './agent-findings.ts';

const WEEK_MS = 7 * 86_400_000;
/** Letters asked about in one run: a ceiling on cost when many come at once. */
const PER_RUN = 20;

export function letterProposalsJob(kernel: Pick<Kernel, 'execute' | 'read'>, reader: LetterReader) {
  const actor = aiAgentActor();
  const alreadyRead = new Set<string>();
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
    const byId = new Map(sites.map((s) => [s.id, s.projectId]));
    const cases = await kernel.read(caseList, actor, {});
    const question = {
      stores: sites.map((s) => ({ projectId: s.projectId, name: s.name, city: s.cityName })),
      openCases: cases
        .filter((c) => c.status !== 'closed')
        .map((c) => ({ number: c.number, title: c.title, projectId: byId.get(c.siteId ?? '') ?? '' })),
    };
    for (const m of waiting) {
      try {
        const letter = { subject: m.subject, body: m.body, sentAt: m.sentAt.toISOString() };
        const { findings } = letterReading.parse(await reader.read({ letter, ...question }));
        const from = { kind: 'mail' as const, ref: refOf(m.id), label: m.subject, saidAt: m.sentAt };
        const written = await putFindings(kernel, { findings, sites, from, now });
        alreadyRead.add(m.id);
        run.proposed += written;
        if (written === 0) run.nothing += 1;
      } catch {
        // The provider is away or answered in another shape: read again at the next run.
        run.failed += 1;
      }
    }
    return run;
  };
}
