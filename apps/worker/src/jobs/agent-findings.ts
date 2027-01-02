// D-07, D-88: what the central agent found in a text goes into OCS here, whatever the model answered. The store must be one
// of ours. A case, a task, a note, a store status, an installation that took place, a
// case that moves on and a task that is done wait for a person under Decisions (D-91); the sensor count and the installation date are kept
// as what the source states (R49, D-85): they change nothing until a person settles them. An answer to an empty question of a
// form waits for a person on that form (D-56). A client's PO, DPIA or LPA becomes a record a person confirms (E13 AC1, D-45).
import { aiAgentActor, DomainError, type Kernel } from '@ocs/core/kernel';
import { countryCompliance, proposeCountry, proposeRecord, siteCommercial } from '@ocs/core/commercial';
import { proposeAnswers } from '@ocs/core/forms';
import { recordStoreFact } from '@ocs/core/lifecycle';
import { statedSensors } from '@ocs/core/quotations';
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
  if (!site || f.kind === 'sensor_count' || f.kind === 'installation_date') return undefined;
  if (f.kind === 'answer' || f.kind === 'client_po' || f.kind === 'approval') return undefined;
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

/**
 * A client's PO: the record on its first store and, for a batch, a proposal to link the other ones. Nothing when a store is
 * not ours or one of them has a PO with this number already, confirmed or waiting. True: something was written.
 */
async function putPo(
  kernel: Pick<Kernel, 'execute' | 'read'>,
  f: Extract<Finding, { kind: 'client_po' }>,
  sites: readonly Site[],
  from: FoundIn,
  now: Date,
): Promise<boolean> {
  const actor = aiAgentActor();
  const wanted = [...new Set([f.projectId, ...f.otherStores])];
  const stores = wanted.flatMap((id) => sites.filter((s) => s.projectId === id));
  const [home, ...others] = stores;
  // A PO on some of its stores only would count its whole amount on those: people enter such a one.
  if (!home || stores.length !== wanted.length) return false;
  if (stores.some((s) => s.clientId !== home.clientId || s.countryCode !== home.countryCode)) return false;
  const same = (reference: string | null) => reference?.trim().toLowerCase() === f.number.toLowerCase();
  for (const { id: siteId } of stores) {
    const records = await kernel.read(siteCommercial, actor, { siteId });
    if (records.some((r) => r.kind === 'client_po' && same(r.reference))) return false;
  }
  // OCS converts with a rate and its day; the agent has none, so another currency is named for the person who confirms.
  const inEuro = f.amount !== null && f.currency === 'EUR';
  const amount =
    f.amount !== null && !inEuro ? `; amount in the PO: ${f.amount} ${f.currency ?? ''}`.trimEnd() : '';
  const sourceRef = `${from.label.trim().slice(0, 200)} (${from.ref})${amount}`;
  const recordDate = f.date ?? day(from.saidAt < now ? from.saidAt : now);
  const { id: recordId } = await kernel.execute(
    proposeRecord,
    actor,
    {
      ...{ siteId: home.id, kind: 'client_po', reference: f.number, recordDate, part: f.part, sourceRef },
      ...(inEuro ? { money: { amount: f.amount ?? '', currency: 'EUR' } } : {}),
    },
    'system',
  );
  if (others.length > 0) {
    const input = { recordId, siteIds: others.map((s) => s.id) };
    const source = { kind: from.kind, ref: from.ref };
    const proposal = {
      siteId: home.id,
      targetCommand: 'commercial.record.linkSites' as const,
      input,
      source,
    };
    await kernel.execute(createAiProposal, actor, proposal, 'system');
  }
  return true;
}

/**
 * How a DPIA or LPA stands, where the client agrees them (D-45 (3)): per country or on the store. Nothing when the text means
 * the other one, when OCS has the same or a later status, or when a confirmed approval stands: only a person replaces that. A
 * store has no record of an LPA of its own.
 */
async function putApproval(
  kernel: Pick<Kernel, 'execute' | 'read'>,
  f: Extract<Finding, { kind: 'approval' }>,
  sites: readonly Site[],
  from: FoundIn,
  now: Date,
): Promise<boolean> {
  const actor = aiAgentActor();
  const site = sites.find((s) => s.projectId === f.projectId);
  if (!site) return false;
  const { clientId, countryCode, id: siteId } = site;
  const { scope, records } = await kernel.read(countryCompliance, actor, { clientId });
  if ((scope === 'country') !== (f.covers === 'country')) return false;
  const recordDate = f.date ?? day(from.saidAt < now ? from.saidAt : now);
  const stands = (r: { status: string; confirmed: boolean; recordDate: string }) =>
    r.status === f.status || (r.status === 'approved' && r.confirmed) || r.recordDate > recordDate;
  const said = {
    status: f.status,
    recordDate,
    sourceRef: `${from.label.trim().slice(0, 200)} (${from.ref})`,
  };
  if (scope === 'country') {
    if (records.some((r) => r.countryCode === countryCode && r.kind === f.approval && stands(r)))
      return false;
    const reference = f.reference ? { reference: f.reference } : {};
    const record = { clientId, countryCode, kind: f.approval, ...said, ...reference };
    await kernel.execute(proposeCountry, actor, record, 'system');
    return true;
  }
  if (f.approval === 'lpa') return false;
  const own = await kernel.read(siteCommercial, actor, { siteId });
  if (own.some((r) => r.kind === 'dpia' && stands(r))) return false;
  // A store's record has no number for a DPIA: the person who confirms sees it in the source.
  const number = f.reference ? `; document ${f.reference}` : '';
  const record = { siteId, kind: 'dpia' as const, ...said, sourceRef: said.sourceRef + number };
  await kernel.execute(proposeRecord, actor, record, 'system');
  return true;
}

/** The types a text names, left out when one is not ours or they do not add up: the number is still worth recording. */
function typesOf(f: Extract<Finding, { kind: 'sensor_count' }>) {
  const read = statedSensors.safeParse(f.sensors);
  return read.success && read.data.reduce((sum, s) => sum + s.count, 0) === Number(f.value)
    ? read.data
    : undefined;
}

/** Writes the findings of one source and says how many were written. OCS refusing one does not hold up the others. */
export async function putFindings(
  kernel: Pick<Kernel, 'execute' | 'read'>,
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
        const sensors = f.kind === 'sensor_count' ? typesOf(f) : undefined;
        const fact = {
          siteId: site.id,
          ...said,
          ...(sensors && { sensors }),
          sourceKind,
          sourceRef: from.ref,
        };
        await kernel.execute(recordStoreFact, actor, fact, 'system');
      } else if (f.kind === 'client_po') {
        if (!(await putPo(kernel, f, sites, from, now))) continue;
      } else if (f.kind === 'approval') {
        if (!(await putApproval(kernel, f, sites, from, now))) continue;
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
