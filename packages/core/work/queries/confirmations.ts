// work.confirmation.list — issue 295 (D-58 steps 3–4): every kind of record that waits for a person to confirm it,
// one row each with its client (and store where it has one), for the Proposals page. A kind is listed only when the
// person holds the permission that confirms it; row-level security limits the rows to the clients they may see. With
// state "decided": the records a person confirmed or decided in the last seven days, from the audit log (D-69).
import { z } from 'zod';
import { commercialPermissions as commercial } from '../../commercial/index.ts';
import { pendingCommercial, pendingCountryCompliance, pendingPoExceptions } from '../../commercial/index.ts';
import { filesPermissions, pendingFiles } from '../../files/index.ts';
import {
  type AnswerChange,
  formsPermissions,
  formsToReview,
  pendingFormAnswers,
  pendingStoreProposals,
} from '../../forms/index.ts';
import {
  installersPermissions,
  pendingInstallerDocuments,
  pendingInstallerQuotes,
  pendingSupplierInvoices,
} from '../../installers/index.ts';
import { defineQuery, grantOf, type PermissionKey } from '../../kernel/index.ts';
import { lifecyclePermissions, pendingStoreFacts, settledStoreFacts } from '../../lifecycle/index.ts';
import { pendingShipments, shipmentsPermissions } from '../../shipments/index.ts';
import { workPermissions } from '../permissions.ts';
import { archivedClientIds, decisionsSince } from '../repository.ts';

const WEEK_MS = 7 * 86_400_000;

export interface Confirmation {
  readonly kind: string;
  readonly clientId: string;
  readonly siteId: string | null;
  readonly id: string;
  /** Reference, amount or name to recognise the record by. */
  readonly label: string;
  readonly sourceRef?: string | null;
  /** What a person has to see before a click records it: the document, its amount and every store it covers. */
  readonly details?: {
    readonly what: string;
    readonly status: string | null;
    readonly reference: string | null;
    readonly on: string | null;
    /** The installer or the carrier: internal. */
    readonly who: string | null;
    readonly countryCode: string | null;
    readonly money: {
      readonly amount: string;
      readonly currency: string;
      readonly eur: string | null;
    } | null;
    readonly siteIds: readonly string[];
  };
  /** A decided form answer: the question, the value and what it replaced. */
  readonly change?: AnswerChange;
  /** R49: a value of a store that sources state otherwise; `used` is what OCS uses, null when it has none. */
  readonly stated?: {
    readonly fact: string;
    readonly used: string | null;
    readonly values: readonly string[];
    readonly source: string;
    /** Which sensors make up the only value stated; null: the source does not say. */
    readonly sensors?: readonly { readonly type: string; readonly count: number }[] | null;
  };
  /** With state "decided": what was decided, by whom and when. */
  readonly decided?: {
    readonly decision: 'confirmed' | 'accepted' | 'rejected' | 'returned';
    readonly by: string;
    readonly at: string;
    readonly reason: string | null;
  };
}

/** The records that wait, or with ids those records whatever their state. */
type Loader = (tx: Parameters<typeof pendingFiles>[0], ids?: readonly string[]) => Promise<Confirmation[]>;
const SOURCES: readonly (readonly [PermissionKey, Loader])[] = [
  [commercial.confirmRecord, pendingCommercial],
  [commercial.confirmCountry, pendingCountryCompliance],
  [commercial.approvePoException, pendingPoExceptions],
  [installersPermissions.confirmQuote, pendingInstallerQuotes],
  [installersPermissions.confirmSupplierInvoice, pendingSupplierInvoices],
  [installersPermissions.confirmDocument, pendingInstallerDocuments],
  [filesPermissions.confirmFile, pendingFiles],
  [shipmentsPermissions.confirmShipment, pendingShipments],
  [formsPermissions.decideProposal, pendingFormAnswers],
  [formsPermissions.reviewRequest, formsToReview],
  [formsPermissions.decideStore, pendingStoreProposals],
];

/** The command that refuses a record of a kind; its event counts as a decision only when nobody had confirmed it. */
const REFUSED_BY: Partial<Record<string, PermissionKey>> = {
  [commercial.confirmRecord]: commercial.archiveRecord,
  [commercial.confirmCountry]: commercial.rejectCountry,
  [installersPermissions.confirmQuote]: installersPermissions.rejectQuote,
  [installersPermissions.confirmSupplierInvoice]: installersPermissions.rejectSupplierInvoice,
  [installersPermissions.confirmDocument]: installersPermissions.rejectDocument,
  [shipmentsPermissions.confirmShipment]: shipmentsPermissions.rejectShipment,
  [filesPermissions.confirmFile]: filesPermissions.rejectFile,
};

const decisionOf = (e: {
  by: string;
  at: Date;
  after: Record<string, unknown> | null;
}): NonNullable<Confirmation['decided']> => {
  const word = e.after?.decision ?? e.after?.status;
  const reason = e.after?.rejectReason ?? e.after?.reason;
  return {
    decision:
      word === 'reviewed' || word === 'accepted'
        ? 'accepted'
        : word === 'rejected' || word === 'returned'
          ? word
          : 'confirmed',
    by: e.by,
    at: e.at.toISOString(),
    reason: typeof reason === 'string' ? reason : null,
  };
};

export const openConfirmations = defineQuery({
  name: 'work.confirmation.list',
  permission: workPermissions.confirmations,
  input: z.object({ state: z.enum(['open', 'decided']).optional() }),
  handle: async (ctx, i) => {
    const may = (key: PermissionKey) => ctx.actor.roles.some((r) => (grantOf(key)?.roles ?? []).includes(r));
    const mine = SOURCES.filter(([key]) => may(key));
    const settles = may(lifecyclePermissions.settleStoreFact);
    const out: Confirmation[] = [];
    if (i.state !== 'decided') {
      for (const [, load] of mine) out.push(...(await load(ctx.tx)));
      if (settles) out.push(...(await pendingStoreFacts(ctx.tx)));
      // D-106: nothing waits for a decision at a client in the archive.
      const gone = await archivedClientIds(ctx.tx);
      return out.filter((c) => !gone.has(c.clientId));
    }
    // A permission has the name of its command, and the audit log names the command.
    const since = new Date(ctx.now.getTime() - WEEK_MS);
    const done = await decisionsSince(
      ctx.tx,
      mine.flatMap(([key]) => [key, REFUSED_BY[key]].filter((k) => k !== undefined)),
      since,
    );
    for (const [key, load] of mine) {
      const events = done.filter(
        (e) => e.command === key || (e.command === REFUSED_BY[key] && e.after?.decision === 'rejected'),
      );
      if (events.length === 0) continue;
      const records = await load(ctx.tx, [...new Set(events.map((e) => e.recordId))]);
      const byId = new Map(records.map((r) => [r.id, r]));
      for (const e of events) {
        const record = byId.get(e.recordId);
        if (record) out.push({ ...record, decided: decisionOf(e) });
      }
    }
    // Settled per value of a store, while the audit log names only the store: read from the statements themselves.
    if (settles) out.push(...(await settledStoreFacts(ctx.tx, since)));
    return out.sort((a, b) => (b.decided?.at ?? '').localeCompare(a.decided?.at ?? ''));
  },
});
