// cases.caseDetail.read — E6 AC1–AC2: the internal (staff) view of a case — every field, its devices and work items,
// and the case ETA: the latest ETA among its open blocking work items (case-rules "One problem = one case"); none
// when no open blocking work item has an ETA. Never used for a client: the client projection is a separate query.
import { z } from 'zod';
import { defineQuery, NotFound } from '../../kernel/index.ts';
import { casesPermissions } from '../permissions.ts';
import { caseById, caseNumber, devicesOf, workItemNumber, workItemsOf } from '../repository.ts';
import { NEXT_ITEM_STATUS, NEXT_STATUS } from '../rules/case-states.config.ts';
import { missingFacts } from '../rules/triage.ts';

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
    const devices = await devicesOf(ctx.tx, c.id);
    return {
      ...c,
      /** The statuses it may move to now (case-rules, States); closing is a separate step from resolved. */
      nextStatuses: NEXT_STATUS[c.status],
      number: caseNumber(c.number),
      devices: devices.map((d) => d.sn),
      /** What R&D still needs to know (E6 AC6); empty when a work item may go to them. */
      missingFacts: missingFacts(c, devices.length),
      workItems: items.map((w) => ({
        id: w.id,
        number: workItemNumber(w.team, w.number),
        team: w.team,
        title: w.title,
        ownerId: w.ownerId,
        status: w.status,
        blocking: w.blocking,
        eta: w.eta,
        rejectReason: w.rejectReason,
        nextStatuses: NEXT_ITEM_STATUS[w.status],
      })),
      eta: etas.length > 0 ? (etas.sort().at(-1) ?? null) : null,
    };
  },
});
