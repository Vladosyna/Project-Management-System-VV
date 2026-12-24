// D-58: a person only sees proposals that can be accepted. The target command is tried out as the person would run it, in a
// savepoint that is always rolled back: nothing is written, no event leaves, and a refusal by one of its rules reaches the
// agent with its clause. The target also says which client and store it is about: the proposal must stand there.
import { storeOfCase } from '../cases/index.ts';
import { storeOfRequest } from '../forms/index.ts';
import { storeOfInstallerRecord } from '../installers/index.ts';
import { ValidationFailed, type CommandContext } from '../kernel/index.ts';
import { storesOfQuotations } from '../quotations/index.ts';
import { itemsOf } from '../shipments/index.ts';
import { proposalTargets, REHEARSED, REHEARSED_AS_AGENT, type ProposalTarget } from './proposal-targets.ts';
import { lockActiveAction } from './repository.ts';

class Undo extends Error {}
interface About {
  readonly jobId?: string;
  readonly invoiceId?: string;
  readonly quotationId?: string;
  readonly shipmentId?: string;
  readonly requestId?: string;
  readonly caseId?: string;
  readonly actionId?: string;
}

/** Whether the job, invoice, quotation, shipment, form, case or action of the input belongs to this store; an input that names its store does. */
async function standsOn(tx: CommandContext['tx'], siteId: string, about: About): Promise<boolean> {
  if (about.jobId ?? about.invoiceId) return (await storeOfInstallerRecord(tx, about)) === siteId;
  if (about.requestId) return (await storeOfRequest(tx, about.requestId)) === siteId;
  if (about.caseId) return (await storeOfCase(tx, about.caseId)) === siteId;
  if (about.actionId) return (await lockActiveAction(tx, about.actionId))?.siteId === siteId;
  if (about.shipmentId) return (await itemsOf(tx, [about.shipmentId])).some((x) => x.siteId === siteId);
  if (!about.quotationId) return true;
  return (await storesOfQuotations(tx, [about.quotationId])).some((s) => s.siteId === siteId);
}

export async function rehearse(
  ctx: CommandContext,
  siteId: string | undefined,
  target: ProposalTarget,
  input: unknown,
): Promise<void> {
  if (!REHEARSED.has(target)) return;
  // A person decides, also when the central agent (a system actor) proposes.
  const person = { ...structuredClone(ctx.actor), kind: 'staff' } as { via?: string } & typeof ctx.actor;
  // Its own role decides nothing; a PM does (D-91).
  if (person.roles.includes('ai_agent')) person.roles = ['pm'];
  if (!REHEARSED_AS_AGENT.has(target)) delete person.via;
  const handle = proposalTargets[target].handle as (c: CommandContext, i: unknown) => Promise<unknown>;
  await ctx.tx
    .transaction(async (tx) => {
      await handle(
        { tx, actor: person, now: ctx.now, newId: () => ctx.newId(), emit: () => undefined },
        input,
      );
      throw new Undo();
    })
    .catch((e: unknown) => {
      if (!(e instanceof Undo)) throw e;
    });
  if (siteId !== undefined && !(await standsOn(ctx.tx, siteId, input as About)))
    throw new ValidationFailed([{ path: 'siteId', message: 'propose it on the store this record is about' }]);
}
