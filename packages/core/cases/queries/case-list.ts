// cases.caseList.read — E6: the staff list of cases — number, client, internal title, priority, status, visibility;
// open cases first, then closed, newest first within each. Staff only (the client reads cases.clientCases.read).
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { casesPermissions } from '../permissions.ts';
import { allCases, caseNumber } from '../repository.ts';

export const caseList = defineQuery({
  name: 'cases.caseList.read',
  permission: casesPermissions.caseList,
  input: z.object({}),
  handle: async (ctx) => {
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
    }));
    return [...rows.filter((r) => r.status !== 'closed'), ...rows.filter((r) => r.status === 'closed')];
  },
});
