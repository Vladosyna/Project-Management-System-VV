// cases.caseList.read — E6: the staff list of cases — number, client, internal title, priority, status, visibility,
// the teams with an open blocking work item and the case ETA (the latest of those, as in the detail);
// open cases first, then closed, newest first within each. Staff only (the client reads cases.clientCases.read).
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { casesPermissions } from '../permissions.ts';
import { allCases, caseNumber, openBlockingItems } from '../repository.ts';

export const caseList = defineQuery({
  name: 'cases.caseList.read',
  permission: casesPermissions.caseList,
  input: z.object({}),
  handle: async (ctx) => {
    const items = await openBlockingItems(ctx.tx);
    const rows = (await allCases(ctx.tx)).map(({ c, clientCode }) => ({
      id: c.id,
      number: caseNumber(c.number),
      clientCode,
      title: c.title,
      priority: c.priority,
      status: c.status,
      visibility: c.visibility,
      ownerId: c.ownerId,
      clientTitle: c.clientTitle,
      committedClientDate: c.committedClientDate,
      siteId: c.siteId,
      waitingOn: c.waitingOn,
      teams: [...new Set(items.filter((w) => w.caseId === c.id).map((w) => w.team))],
      eta:
        items
          .filter((w) => w.caseId === c.id)
          .flatMap((w) => w.eta ?? [])
          .sort()
          .at(-1) ?? null,
    }));
    return [...rows.filter((r) => r.status !== 'closed'), ...rows.filter((r) => r.status === 'closed')];
  },
});
