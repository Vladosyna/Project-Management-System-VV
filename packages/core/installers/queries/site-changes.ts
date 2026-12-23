// installers.changes.read — I2 (D-58): what installers billed outside their approved quotes at one store, newest first,
// with the decision and who pays; and what approved changes cost per payer in EUR. Staff only (rule 5).
import { z } from 'zod';
import { fmtCents, signedCents } from '../../commercial/index.ts';
import { defineQuery } from '../../kernel/index.ts';
import { installersPermissions } from '../permissions.ts';
import { CHANGE_PAYERS, changesOfSite } from '../repository.ts';

export const siteChanges = defineQuery({
  name: 'installers.changes.read',
  permission: installersPermissions.changes,
  input: z.object({ siteId: z.uuid() }),
  handle: async (ctx, i) => {
    const rows = await changesOfSite(ctx.tx, i.siteId);
    return {
      changes: rows.map(({ change: c, installer }) => ({
        id: c.id,
        installer,
        kind: c.kind,
        description: c.description,
        amount: c.amount,
        currency: c.currency,
        eur: c.eurAmount,
        reason: c.reason,
        sourceRef: c.sourceRef,
        byAi: c.recordedVia === 'ai',
        recordedOn: c.createdAt.toISOString().slice(0, 10),
        status: c.status,
        payer: c.payer,
        decisionRef: c.decisionRef,
      })),
      approvedEur: Object.fromEntries(
        CHANGE_PAYERS.map((p) => [
          p,
          fmtCents(
            rows
              .filter(({ change: c }) => c.status === 'approved' && c.payer === p)
              .reduce((sum, { change: c }) => sum + signedCents(c.eurAmount), 0n),
          ),
        ]),
      ) as Record<(typeof CHANGE_PAYERS)[number], string>,
    };
  },
});
