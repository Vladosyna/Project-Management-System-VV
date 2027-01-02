// org.client.list — E1 AC1. RLS limits the rows: staff see every client, a client user only its own.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { orgPermissions } from '../permissions.ts';
import { listActiveClients, listArchivedClients } from '../repository.ts';

export const clientList = defineQuery({
  name: 'org.client.list',
  permission: orgPermissions.clientList,
  /** `archived` (D-106): the clients in the archive instead, for staff. */
  input: z.object({ archived: z.boolean().optional() }),
  handle: async (ctx, i) => {
    if (i.archived && ctx.actor.kind !== 'staff') return [];
    return (await (i.archived ? listArchivedClients : listActiveClients)(ctx.tx)).map((c) => ({
      id: c.id,
      shortCode: c.shortCode,
      name: c.name,
      // D-98, internal: whether the client approves every calibration first.
      ...(ctx.actor.kind === 'staff' ? { calibrationApproval: c.calibrationApproval } : {}),
    }));
  },
});
