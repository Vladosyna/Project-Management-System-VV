// D-07, D-88: what the central agent found in a text goes into OCS here, whatever the model answered. The store must be one
// of ours. A case, a task, a note, a store status, an installation that took place, a
// case that moves on and a task that is done wait for a person under Decisions (D-91); the sensor count and the installation date are kept
// as what the source states (R49, D-85): they change nothing until a person settles them. An answer to an empty question of a
// form waits for a person on that form (D-56).
import { aiAgentActor, DomainError, type Kernel } from '@ocs/core/kernel';
import { proposeAnswers } from '@ocs/core/forms';
import { recordStoreFact } from '@ocs/core/lifecycle';
import type { caseList } from '@ocs/core/cases';
import type { siteList } from '@ocs/core/org';
import { createAiProposal, type openActions } from '@ocs/core/work';
import type { Finding } from '../adapters/letter-reader/index.ts';
import type { EmptyAnswer } from './empty-answers.ts';

const WEEK_MS = 7 * 86_400_000;
const day = (d: Date) => d.toISOString().slice(0, 10);
type Site = Awaited<ReturnType<typeof siteList.handle>>[number];

/** The open work a text may be about; the model sees numbers and titles, the ids stay here. */
export interface OpenWork {
  readonly cases: Awaited<ReturnType<typeof caseList.handle>>;
  readonly tasks: Awaited<ReturnType<typeof openActions.handle>>;
}
const taskRef = (id: string) => id.slice(0, 8);
export const openWorkFor = (work: OpenWork, sites: readonly Site[]) => {
  const byId = new Map(sites.map((s) => [s.id, s.projectId]));
  return {
    openCases: work.cases
      .filter((c) => c.status !== 'closed')
      .map((c) => ({ number: c.number, title: c.title, projectId: byId.get(c.siteId ?? '') ?? '' })),
    openTasks: work.tasks
      .filter((a) => byId.has(a.siteId ?? ''))
      .map((a) => ({ ref: taskRef(a.id), title: a.title, projectId: byId.get(a.siteId ?? '') ?? '' })),
  };
};

export interface FoundIn {
  readonly kind: 'mail' | 'form';
  readonly ref: string;
  readonly label: string;
  /** When the source said it. */
  readonly saidAt: Date;
}

/** The command a finding becomes; undefined: no store of ours, or nobody to own the work. */
function targetOf(f: Finding, sites: readonly Site[], work: OpenWork, source: FoundIn, now: Date) {
  const site = sites.find((s) => s.projectId === f.projectId);
  // A case and a task know no form as a source: the reference says which one.
  const from = { kind: source.kind === 'form' ? ('manual' as const) : source.kind, ref: source.ref };
  if (!site || f.kind === 'sensor_count' || f.kind === 'installation_date' || f.kind === 'answer')
    return undefined;
  const siteId = site.id;
  if (f.kind === 'note') return { siteId, targetCommand: 'work.note.save', input: { siteId, body: f.body } };
  if (f.kind === 'store_status') {
    const reason = f.status === 'open' ? {} : { reason: f.reason };
    return { siteId, targetCommand: 'org.site.setStatus', input: { siteId, status: f.status, ...reason } };
  }
  if (f.kind === 'installed') {
    // D-90: with the steps missed before it, on the day and with the proof; OCS refuses a day to come.
    const evidence = `${source.label} (${source.ref})`.slice(0, 500);
    const evidenceKind = source.kind === 'mail' ? 'email' : 'record';
    const input = { siteId, step: 'installed', doneOn: f.doneOn, withEarlier: true, evidence, evidenceKind };
    return { siteId, targetCommand: 'lifecycle.step.record', input };
  }
  if (f.kind === 'case_status') {
    const about = work.cases.find((c) => c.number === f.number && c.siteId === siteId);
    if (!about) return undefined;
    const input = { caseId: about.id, status: f.status, ...(f.waitingOn ? { waitingOn: f.waitingOn } : {}) };
    return { siteId, targetCommand: 'cases.caseStatus.set', input };
  }
  if (f.kind === 'task_done') {
    const about = work.tasks.filter((a) => taskRef(a.id) === f.task && a.siteId === siteId);
    if (about.length !== 1) return undefined;
    return { siteId, targetCommand: 'work.action.complete', input: { actionId: about[0]?.id } };
  }
  const ownerId = site.pmId;
  if (!ownerId) return undefined;
  if (f.kind === 'case') {
    const { type, priority, title } = f;
    const input = { clientId: site.clientId, siteId, ownerId, type, priority, title, source: from };
    return { siteId, targetCommand: 'cases.case.open', input };
  }
  // SOP-DEL-03: every action has a date. None in the text: a week, for the person to change.
  const due = f.due ?? day(new Date(now.getTime() + WEEK_MS));
  const input = { siteId, title: f.title, owner: { userId: ownerId }, source: from, due };
  return { siteId, targetCommand: 'work.action.create', input };
}

/** Writes the findings of one source and says how many were written. OCS refusing one does not hold up the others. */
export async function putFindings(
  kernel: Pick<Kernel, 'execute'>,
  {
    findings,
    sites,
    work,
    from,
    now,
    empty = [],
  }: {
    findings: Finding[];
    sites: readonly Site[];
    work: OpenWork;
    from: FoundIn;
    now: Date;
    empty?: readonly EmptyAnswer[];
  },
): Promise<number> {
  const actor = aiAgentActor();
  const source = { kind: from.kind, ref: from.ref };
  const label = from.label.trim().slice(0, 200);
  let written = 0;
  for (const f of findings) {
    try {
      if (f.kind === 'sensor_count' || f.kind === 'installation_date') {
        const site = sites.find((s) => s.projectId === f.projectId);
        if (!site) continue;
        const said = { fact: f.kind, value: f.value, statedOn: day(from.saidAt < now ? from.saidAt : now) };
        const sourceKind = from.kind === 'mail' ? 'email' : 'record';
        const fact = { siteId: site.id, ...said, sourceKind, sourceRef: from.ref };
        await kernel.execute(recordStoreFact, actor, fact, 'system');
      } else if (f.kind === 'answer') {
        const asked = empty.find((e) => e.ref === f.field && e.projectId === f.projectId);
        if (!asked) continue;
        // One command each: the form refuses a value of another type, and only that one.
        const value = asked.format.startsWith('number') ? Number(f.value) : f.value;
        const sourceMessage = label ? `${label} (${from.ref})` : from.ref;
        const answer = {
          requestId: asked.requestId,
          answers: [{ field: asked.field, value }],
          sourceMessage,
        };
        await kernel.execute(proposeAnswers, actor, answer, 'system');
      } else {
        const target = targetOf(f, sites, work, from, now);
        if (!target) continue;
        const proposal = { ...target, source: { ...source, ...(label ? { label } : {}) } };
        await kernel.execute(createAiProposal, actor, proposal, 'system');
      }
      written += 1;
    } catch (e) {
      if (!(e instanceof DomainError)) throw e;
    }
  }
  return written;
}
