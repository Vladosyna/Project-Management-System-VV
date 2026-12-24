// D-07, E7: the central agent reads the letters that wait for a person and proposes a case or a task. It writes nothing but
// proposals (work.proposal.create): a person accepts, changes or rejects each one under Decisions, and still sorts the
// letter. The model's answer is checked here: the store must be one of ours, its PM is the owner, the priority never P0. Only
// client letters of the last 7 days, each once: a letter with a proposal, also a decided one, is not read again.
import { caseList, mailInbox } from '@ocs/core/cases';
import { type Kernel, systemActor } from '@ocs/core/kernel';
import { siteList } from '@ocs/core/org';
import { createAiProposal, openAiProposals } from '@ocs/core/work';
import { letterReading, type LetterReader } from '../adapters/letter-reader/index.ts';

const WEEK_MS = 7 * 86_400_000;
/** Letters asked about in one run: a ceiling on cost when many come at once. */
const PER_RUN = 20;

export function letterProposalsJob(kernel: Pick<Kernel, 'execute' | 'read'>, reader: LetterReader) {
  const actor = systemActor('ai-central');
  const nothingToDo = new Set<string>();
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
      .filter((m) => !known.has(refOf(m.id)) && !nothingToDo.has(m.id))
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
        const said = letterReading.parse(await reader.read({ letter, ...question }));
        const site = said.kind === 'nothing' ? undefined : sites.find((s) => s.projectId === said.projectId);
        const ownerId = site?.pmId;
        // No store of ours, or nobody to own it: a person sorts the letter as before.
        if (said.kind === 'nothing' || !site || !ownerId) {
          nothingToDo.add(m.id);
          run.nothing += 1;
          continue;
        }
        const ref = refOf(m.id);
        const source = { kind: 'mail' as const, ref };
        const target =
          said.kind === 'case'
            ? {
                targetCommand: 'cases.case.open' as const,
                input: {
                  ...{ clientId: site.clientId, siteId: site.id, ownerId },
                  ...{ type: said.type, priority: said.priority, title: said.title, source },
                },
              }
            : {
                targetCommand: 'work.action.create' as const,
                input: {
                  ...{ siteId: site.id, title: said.title, owner: { userId: ownerId }, source },
                  // SOP-DEL-03: every action has a date. None in the letter: a week, for the person to change.
                  due: said.due ?? new Date(now.getTime() + WEEK_MS).toISOString().slice(0, 10),
                },
              };
        const label = m.subject.trim().slice(0, 200);
        const proposal = { siteId: site.id, ...target, source: { ...source, ...(label ? { label } : {}) } };
        await kernel.execute(createAiProposal, actor, proposal, 'system');
        run.proposed += 1;
      } catch {
        // The provider is away or answered in another shape: read again at the next run.
        run.failed += 1;
      }
    }
    return run;
  };
}
