// work.confirmation.list — issue 295 (D-58 steps 3–4): every kind of record that waits for a person to confirm it,
// one row each with its client (and store where it has one), for the Proposals page. A kind is listed only when the
// person holds the permission that confirms it; row-level security limits the rows to the clients they may see.
import { z } from 'zod';
import { commercialPermissions as commercial } from '../../commercial/index.ts';
import { pendingCommercial, pendingCountryCompliance } from '../../commercial/index.ts';
import { filesPermissions, pendingFiles } from '../../files/index.ts';
import {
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
import { pendingShipments, shipmentsPermissions } from '../../shipments/index.ts';
import { workPermissions } from '../permissions.ts';

export interface Confirmation {
  readonly kind: string;
  readonly clientId: string;
  readonly siteId: string | null;
  readonly id: string;
  /** Reference, amount or name to recognise the record by. */
  readonly label: string;
}

type Loader = (tx: Parameters<typeof pendingFiles>[0]) => Promise<Confirmation[]>;
const SOURCES: readonly (readonly [PermissionKey, Loader])[] = [
  [commercial.confirmRecord, pendingCommercial],
  [commercial.confirmCountry, pendingCountryCompliance],
  [installersPermissions.confirmQuote, pendingInstallerQuotes],
  [installersPermissions.confirmSupplierInvoice, pendingSupplierInvoices],
  [installersPermissions.confirmDocument, pendingInstallerDocuments],
  [filesPermissions.confirmFile, pendingFiles],
  [shipmentsPermissions.confirmShipment, pendingShipments],
  [formsPermissions.decideProposal, pendingFormAnswers],
  [formsPermissions.reviewRequest, formsToReview],
  [formsPermissions.decideStore, pendingStoreProposals],
];

export const openConfirmations = defineQuery({
  name: 'work.confirmation.list',
  permission: workPermissions.confirmations,
  input: z.object({}),
  handle: async (ctx) => {
    const out: Confirmation[] = [];
    for (const [key, load] of SOURCES) {
      const roles = grantOf(key)?.roles ?? [];
      if (ctx.actor.roles.some((r) => roles.includes(r))) out.push(...(await load(ctx.tx)));
    }
    return out;
  },
});
