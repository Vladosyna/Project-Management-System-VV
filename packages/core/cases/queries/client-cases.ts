// cases.clientCases.read — D-53 / E6 AC4: the client's own projection. Only its client-visible cases (RLS 0038), each
// with the client title, a simple status (case-rules "Visibility": Received, Investigating, Fix in progress, Waiting on
// you, Resolved), the committed client date and the published thread. Fields are picked here: never the internal
// title, internal ETA, work items, owner, R&D names, author ids or partner names.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { casesPermissions } from '../permissions.ts';
import { caseNumber, threadOf, visibleCases, type CaseRow } from '../repository.ts';

const simple = (c: CaseRow) => {
  if (c.status === 'resolved' || c.status === 'closed') return 'resolved' as const;
  if (c.status === 'fix_ready' || c.status === 'verifying') return 'fix_in_progress' as const;
  if (c.status === 'waiting' && c.waitingOn === 'client') return 'waiting_on_you' as const;
  if (c.status === 'new' || c.status === 'triaged') return 'received' as const;
  return 'investigating' as const;
};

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
      status: simple(c),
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
