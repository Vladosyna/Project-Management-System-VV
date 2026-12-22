// cases.caseDetail.read — E6 AC1–AC2: the internal (staff) view of a case — every field, its devices and work items,
// and the case ETA: the latest ETA among its open blocking work items (case-rules "One problem = one case"); none
// when no open blocking work item has an ETA. Never used for a client: the client projection is a separate query.
import { z } from 'zod';
import { defineQuery, NotFound } from '../../kernel/index.ts';
import { casesPermissions } from '../permissions.ts';
import { caseById, caseNumber, devicesOf, workItemNumber, workItemsOf } from '../repository.ts';
import { NEXT_STATUS } from '../rules/case-states.config.ts';

const CLOSED_ITEM = new Set(['done', 'rejected']);

export const caseDetail = defineQuery({
  name: 'cases.caseDetail.read',
  permission: casesPermissions.caseDetail,
  input: z.object({ caseId: z.uuid() }),
  handle: async (ctx, i) => {
    const c = await caseById(ctx.tx, i.caseId);
    if (!c) throw new NotFound('case', i.caseId);
    const items = await workItemsOf(ctx.tx, c.id);
    const etas = items
      .filter((w) => w.blocking && !CLOSED_ITEM.has(w.status) && w.eta !== null)
      .map((w) => w.eta ?? '');
    return {
      ...c,
      /** The statuses it may move to now (case-rules, States); closing is a separate step from resolved. */
      nextStatuses: NEXT_STATUS[c.status],
      number: caseNumber(c.number),
      devices: (await devicesOf(ctx.tx, c.id)).map((d) => d.sn),
      workItems: items.map((w) => ({
        id: w.id,
        number: workItemNumber(w.team, w.number),
        team: w.team,
        title: w.title,
        ownerId: w.ownerId,
        status: w.status,
        blocking: w.blocking,
        eta: w.eta,
      })),
      eta: etas.length > 0 ? (etas.sort().at(-1) ?? null) : null,
    };
  },
});
