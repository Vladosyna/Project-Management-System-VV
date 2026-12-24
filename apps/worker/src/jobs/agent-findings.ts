// D-07, D-88: what the central agent found in a text goes into OCS here, whatever the model answered. The store must be one
// of ours. A case, a task and a note wait for a person under Decisions; the sensor count and the installation date are kept
// as what the source states (R49, D-85): they change nothing until a person settles them.
import { aiAgentActor, DomainError, type Kernel } from '@ocs/core/kernel';
import { recordStoreFact } from '@ocs/core/lifecycle';
import type { siteList } from '@ocs/core/org';
import { createAiProposal } from '@ocs/core/work';
import type { Finding } from '../adapters/letter-reader/index.ts';

const WEEK_MS = 7 * 86_400_000;
const day = (d: Date) => d.toISOString().slice(0, 10);
type Site = Awaited<ReturnType<typeof siteList.handle>>[number];

export interface FoundIn {
  readonly kind: 'mail' | 'form';
  readonly ref: string;
  readonly label: string;
  /** When the source said it. */
  readonly saidAt: Date;
}

/** The command a finding becomes; undefined: no store of ours, or nobody to own the work. */
function targetOf(f: Finding, sites: readonly Site[], source: FoundIn, now: Date) {
  const site = sites.find((s) => s.projectId === f.projectId);
  // A case and a task know no form as a source: the reference says which one.
  const from = { kind: source.kind === 'form' ? ('manual' as const) : source.kind, ref: source.ref };
  if (!site || f.kind === 'sensor_count' || f.kind === 'installation_date') return undefined;
  const siteId = site.id;
  if (f.kind === 'note') return { siteId, targetCommand: 'work.note.save', input: { siteId, body: f.body } };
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
  { findings, sites, from, now }: { findings: Finding[]; sites: readonly Site[]; from: FoundIn; now: Date },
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
      } else {
        const target = targetOf(f, sites, from, now);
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
