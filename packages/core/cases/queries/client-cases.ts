// cases.clientCases.read — D-53 / E6 AC4: the client's own projection. Only its client-visible cases (RLS 0038), each
// with the client title, a simple status (case-rules "Visibility": Received, Investigating, Fix in progress, Waiting on
// you, Resolved), the committed client date and the published thread. Fields are picked here: never the internal
// title, internal ETA, work items, owner, R&D names, author ids or partner names.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { clientStatus } from '../client-status.ts';
import { casesPermissions } from '../permissions.ts';
import { caseNumber, threadOf, visibleCases } from '../repository.ts';

export const clientCases = defineQuery({
  name: 'cases.clientCases.read',
  permission: casesPermissions.clientCases,
  input: z.object({}),
  handle: async (ctx) => {
    const cases = await visibleCases(ctx.tx);
    const thread = await threadOf(
      ctx.tx,
      cases.map((c) => c.id),
    );
    return cases.map((c) => ({
      id: c.id,
      number: caseNumber(c.number),
      title: c.clientTitle ?? '',
      status: clientStatus(c),
      committedDate: c.committedClientDate,
      open: c.status !== 'closed',
      thread: thread
        .filter((m) => m.caseId === c.id && m.audience === 'client')
        .map((m) => ({
          id: m.id,
          from: m.authorKind === 'client' ? 'client' : (m.teamLabel ?? 'delivery'),
          body: m.body,
          at: m.createdAt,
        })),
    }));
  },
});
