// D-94: an AI agent may propose that a person confirms a record. Only the person confirms: the agent says which record and
// what else shows it is right. The source the record came with proves nothing new, so it is refused.
import { pendingCommercial, pendingCountryCompliance } from '../commercial/index.ts';
import {
  pendingInstallerDocuments,
  pendingInstallerQuotes,
  pendingSupplierInvoices,
} from '../installers/index.ts';
import { ValidationFailed, type CommandContext } from '../kernel/index.ts';
import { pendingShipments } from '../shipments/index.ts';
import type { ProposalTarget } from './proposal-targets.ts';

type Tx = CommandContext['tx'];
interface Waiting {
  readonly id: string;
  readonly clientId: string;
  readonly siteId: string | null;
  readonly sourceRef: string | null;
}
type Load = (tx: Tx, ids?: readonly string[]) => Promise<Waiting[]>;
const RECORDS: Partial<Record<ProposalTarget, readonly [idField: string, load: Load]>> = {
  'commercial.record.confirm': ['recordId', pendingCommercial],
  'commercial.country.confirm': ['recordId', pendingCountryCompliance],
  'installers.quote.confirm': ['quoteId', pendingInstallerQuotes],
  'installers.supplierInvoice.confirm': ['invoiceId', pendingSupplierInvoices],
  'installers.document.confirm': ['documentId', pendingInstallerDocuments],
  'shipments.shipment.confirm': ['shipmentId', pendingShipments],
};

/** The record a proposal asks to confirm; undefined for every other proposal, and for a record that does not exist. */
export async function recordToConfirm(
  tx: Tx,
  target: ProposalTarget,
  input: Record<string, unknown>,
): Promise<Waiting | undefined> {
  const of = RECORDS[target];
  if (!of) return undefined;
  return (await of[1](tx, [String(input[of[0]])]))[0];
}

export function checkConfirmation(
  record: Waiting | undefined,
  siteId: string | undefined,
  sourceRef: string,
): void {
  if (!record) return;
  if (siteId !== undefined && record.siteId !== siteId)
    throw new ValidationFailed([{ path: 'siteId', message: 'propose it on the store this record is about' }]);
  if (record.sourceRef === sourceRef)
    throw new ValidationFailed([
      {
        path: 'source.ref',
        message:
          'the record came with this source and already waits for a person; name another source that shows it is right',
      },
    ]);
}

/** Without the proposals whose record a person has confirmed or archived in the meantime. */
export async function stillWaiting<P extends { readonly targetCommand: string; readonly input: unknown }>(
  tx: Tx,
  proposals: readonly P[],
): Promise<P[]> {
  const waiting = new Map<string, Set<string>>();
  for (const [target, [, load]] of Object.entries(RECORDS))
    if (proposals.some((p) => p.targetCommand === target))
      waiting.set(target, new Set((await load(tx)).map((r) => r.id)));
  return proposals.filter((p) => {
    const of = RECORDS[p.targetCommand as ProposalTarget];
    return (
      !of || waiting.get(p.targetCommand)?.has(String((p.input as Record<string, unknown>)[of[0]])) === true
    );
  });
}
